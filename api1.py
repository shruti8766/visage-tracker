import cv2, json, base64, sqlite3, numpy as np, insightface, requests
from datetime import datetime
from collections import defaultdict
from typing import Optional
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Form, Query
from fastapi.middleware.cors import CORSMiddleware
from google.oauth2 import id_token
from google.auth.transport import requests as grequests
import uvicorn
from fastapi.responses import RedirectResponse
from fastapi import Body
from fastapi import Request
import hashlib, uuid, os


# =========================
# CONFIG
# =========================
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(BASE_DIR, "attendance.db")

GOOGLE_CLIENT_ID = "42407498438-n1kevj9aap56957roc3p5qbr7r2bviqj.apps.googleusercontent.com"
# =========================
# DATABASE INIT
# =========================
def init_db():
    conn = sqlite3.connect(DB)
    c = conn.cursor()

    c.execute("""CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        name TEXT,
        email TEXT,
        institution TEXT
    )""")

    c.execute("""CREATE TABLE IF NOT EXISTS face_embeddings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT,
        student_id TEXT,
        embedding TEXT
    )""")

    c.execute("""CREATE TABLE IF NOT EXISTS attendance (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT,
        student_id TEXT,
        confidence REAL,
        timestamp TEXT,
        camera_id TEXT
    )""")

    c.execute("""CREATE TABLE IF NOT EXISTS devices (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        last_seen TEXT,
        status TEXT
    )""")

    c.execute("""CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT,
        email TEXT UNIQUE,
        password_hash TEXT,
        role TEXT,
        provider TEXT,
        created_at TEXT
    );
    """)

    conn.commit()
    conn.close()

init_db()

def get_user_id(request: Request) -> str:
    user_id = request.headers.get("X-User-Id")

    if not user_id or user_id == "null" or user_id == "undefined":
        raise HTTPException(401, "Invalid or missing X-User-Id")

    return user_id

def upsert_device(device_id: str, user_id: str, status: str):

    conn = sqlite3.connect(DB)
    conn.execute("""
        INSERT INTO devices (id, user_id, last_seen, status)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            last_seen=excluded.last_seen,
            status=excluded.status
    """, (device_id, user_id, datetime.now().isoformat(), status))

    conn.commit()
    conn.close()


# =========================
# FACE ENGINE
# =========================

class FaceEngine:
    def __init__(self, user_id: str):
        self.user_id = user_id
        self.model = None
        self.embeddings = defaultdict(list)
        self.marked_today = set()
        self.loaded = False

    def load_model(self):
        if not self.model:
            self.model = insightface.app.FaceAnalysis(
                name="buffalo_l",
                providers=["CPUExecutionProvider"]
            )
            self.model.prepare(ctx_id=-1, det_size=(640, 640))

    def load_embeddings(self):
        if self.loaded:
            return
            
        conn = sqlite3.connect(DB)
        cur = conn.cursor()
        cur.execute(
            "SELECT student_id, embedding FROM face_embeddings WHERE user_id = ?",
            (self.user_id,)
        )
        self.embeddings.clear()
        for sid, emb in cur.fetchall():
            self.embeddings[sid].append(np.array(json.loads(emb)))
        conn.close()
        self.loaded = True
        print(f"✅ Loaded {sum(len(v) for v in self.embeddings.values())} embeddings for {len(self.embeddings)} students")

def cosine(a, b):
    return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))

def preprocess_image(img):
    """Preprocess image for better face recognition"""
    if img is None:
        return None
    
    # Convert to RGB (if needed)
    if len(img.shape) == 2:  # Grayscale
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2RGB)
    elif img.shape[2] == 4:  # RGBA
        img = cv2.cvtColor(img, cv2.COLOR_RGBA2RGB)
    
    # Enhance contrast
    lab = cv2.cvtColor(img, cv2.COLOR_RGB2LAB)
    l, a, b = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8,8))
    l = clahe.apply(l)
    lab = cv2.merge((l, a, b))
    img = cv2.cvtColor(lab, cv2.COLOR_LAB2RGB)
    
    # Sharpen slightly
    kernel = np.array([[-1,-1,-1], [-1,9,-1], [-1,-1,-1]])
    img = cv2.filter2D(img, -1, kernel)
    
    return img

# =========================
# APP
# =========================
app = FastAPI(title="VisageTrack Unified API")

from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-User-Id", "Accept"],
)


@app.middleware("http")
async def coop_headers(request, call_next):
    response = await call_next(request)
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin-allow-popups"
    response.headers["Cross-Origin-Embedder-Policy"] = "unsafe-none"
    return response

# =========================
# AUTH
# =========================

@app.post("/api/auth/google")
def google_auth(payload: dict = Body(...)):
    try:
        info = id_token.verify_oauth2_token(
            payload["token"],
            grequests.Request(),
            GOOGLE_CLIENT_ID,
            clock_skew_in_seconds=10
        )
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid Google token")

    uid = info["sub"]
    email = info["email"].lower()  # Normalize email
    google_name = info.get("name", email.split("@")[0]).strip().upper()  # Normalize name to UPPER
    google_avatar = info.get("picture")

    conn = sqlite3.connect(DB)
    cur = conn.cursor()

    cur.execute("SELECT name, provider FROM users WHERE id = ?", (uid,))
    row = cur.fetchone()

    if row:
        stored_name, provider = row
        avatar = google_avatar or f"https://api.dicebear.com/7.x/initials/svg?seed={email}"
    else:
        stored_name = google_name
        provider = "GOOGLE"
        avatar = google_avatar or f"https://api.dicebear.com/7.x/initials/svg?seed={email}"
        cur.execute("""
            INSERT INTO users (id, name, email, password_hash, role, provider, created_at)
            VALUES (?, ?, ?, NULL, ?, ?, ?)
        """, (
            uid,
            stored_name,  # UPPER
            email,        # lower
            "ADMIN",
            "GOOGLE",
            datetime.now().isoformat()
        ))
        conn.commit()

    conn.close()

    return {
        "id": uid,
        "name": stored_name.upper(),  # Always return UPPER for consistent display
        "email": email,
        "role": "ADMIN",
        "avatar": avatar,
        "authProvider": provider,
        "sessionStartedAt": int(datetime.now().timestamp() * 1000)
    }

@app.put("/api/user")
def update_user(request: Request, updates: dict = Body(...)):
    user_id = get_user_id(request)

    conn = sqlite3.connect(DB)
    cur = conn.cursor()

    cur.execute("SELECT name, email, provider FROM users WHERE id = ?", (user_id,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "User not found")

    current_name, current_email, provider = row

    sql_parts = []
    params = []

    # Name — always normalize to UPPER if sent
    if "name" in updates:
        new_name = updates["name"]
        if isinstance(new_name, str):
            new_name = new_name.strip().upper()
            if new_name:
                sql_parts.append("name = ?")
                params.append(new_name)

    # Email — only LOCAL, normalize to lower, case-insensitive uniqueness
    if "email" in updates and updates["email"] is not None:
        if provider == "GOOGLE":
            conn.close()
            raise HTTPException(400, "Cannot change email for Google-authenticated accounts")

        new_email = updates["email"]
        if isinstance(new_email, str):
            new_email = new_email.strip().lower()
            if new_email and new_email != current_email.lower():
                cur.execute("SELECT 1 FROM users WHERE LOWER(email) = ? AND id != ?", (new_email, user_id))
                if cur.fetchone():
                    conn.close()
                    raise HTTPException(409, "Email already in use")
                sql_parts.append("email = ?")
                params.append(new_email)

    # Password — only LOCAL
    if "password" in updates and updates["password"] is not None and str(updates["password"]).strip() != "":
        if provider != "LOCAL":
            conn.close()
            raise HTTPException(400, "Password changes not allowed for Google accounts")
        sql_parts.append("password_hash = ?")
        params.append(hash_password(updates["password"]))

    if not sql_parts:
        conn.close()
        return {"status": "no_changes"}

    sql = f"UPDATE users SET {', '.join(sql_parts)} WHERE id = ?"
    params.append(user_id)
    cur.execute(sql, params)
    conn.commit()
    conn.close()

    return {"status": "updated"}

def hash_password(pw: str):
    salt = os.environ.get("PW_SALT", "static_salt")
    return hashlib.sha256((pw + salt).encode()).hexdigest()

@app.post("/api/auth/signup")
def signup(
    name: str = Form(...),
    email: str = Form(...),
    password: str = Form(...)
):
    name = name.strip().upper()      # Normalize name
    email = email.strip().lower()    # Normalize email

    conn = sqlite3.connect(DB)
    cur = conn.cursor()

    # Case-insensitive email check (prevents duplicates ignoring case)
    cur.execute("SELECT 1 FROM users WHERE LOWER(email) = ?", (email,))
    if cur.fetchone():
        conn.close()
        raise HTTPException(400, "Email already registered")

    uid = str(uuid.uuid4())
    try:
        cur.execute("""
            INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (
            uid,
            name,
            email,
            hash_password(password),
            "ADMIN",
            "LOCAL",
            datetime.now().isoformat()
        ))
        conn.commit()
    except sqlite3.IntegrityError:
        raise HTTPException(400, "Email already registered")
    finally:
        conn.close()

    return {
        "id": uid,
        "name": name,  # Already UPPER
        "email": email,
        "role": "ADMIN",
        "avatar": f"https://api.dicebear.com/7.x/initials/svg?seed={email}",
        "authProvider": "LOCAL",
        "sessionStartedAt": int(datetime.now().timestamp() * 1000)
    }

@app.post("/api/auth/login")
def login(
    email: str = Form(...),
    password: str = Form(...)
):
    email_lower = email.lower()  # Case-insensitive lookup

    conn = sqlite3.connect(DB)
    cur = conn.cursor()

    cur.execute("""
        SELECT id, name, password_hash, role, provider
        FROM users WHERE LOWER(email) = ?
    """, (email_lower,))
    row = cur.fetchone()

    if not row:
        raise HTTPException(401, "Invalid credentials")

    if row[4] == "GOOGLE":
        raise HTTPException(400, "Use Google Sign-In")

    if row[2] != hash_password(password):
        raise HTTPException(401, "Invalid credentials")

    conn.close()

    return {
        "id": row[0],
        "name": row[1].upper(),  # Consistent UPPER display
        "email": email_lower,
        "role": row[3],
        "avatar": f"https://api.dicebear.com/7.x/initials/svg?seed={email_lower}",
        "authProvider": "LOCAL",
        "sessionStartedAt": int(datetime.now().timestamp() * 1000)
    }
# =========================
# STUDENTS
# =========================
@app.post("/api/register")
def register_student(
    request: Request,
    student_id: str = Form(...),
    name: str = Form(...),
    email: str = Form(...),
    institution: str = Form(...)
):
    user_id = get_user_id(request)
    print("REGISTER USER_ID =", user_id)
    print("DB PATH =", DB)


    conn = sqlite3.connect(DB)
    cur = conn.cursor()

    cur.execute(
        "SELECT 1 FROM students WHERE id = ? AND user_id = ?",
        (student_id, user_id)
    )
    if cur.fetchone():
        conn.close()
        raise HTTPException(409, "Student already exists")

    cur.execute(
        "INSERT INTO students (id, user_id, name, email, institution) VALUES (?, ?, ?, ?, ?)",
        (student_id, user_id, name, email, institution)
    )

    conn.commit()
    conn.close()

    return {"status": "registered"}

@app.get("/api/students")
def get_students(request: Request):
    user_id = get_user_id(request)
    print("FETCH STUDENTS FOR USER:", user_id)
    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    cur.execute(
        "SELECT id, name, email, institution FROM students WHERE user_id = ?",
        (user_id,)
    )

    rows = cur.fetchall()
    conn.close()
    return [
        {"id": r[0], "name": r[1], "email": r[2], "institution": r[3]}
        for r in rows
    ]


# =========================
# FACE ENROLLMENT
# =========================
@app.post("/api/enroll-face")
def enroll_face(payload: dict, request: Request):
    user_id = get_user_id(request)

    engine = FaceEngine(user_id)
    engine.load_model()
    engine.load_embeddings()

    student_id = payload["student_id"]
    frames = payload["frames"]

    conn = sqlite3.connect(DB)
    cur = conn.cursor()

    # ✅ AUTHORIZATION CHECK (important)
    cur.execute(
        "SELECT 1 FROM students WHERE id = ? AND user_id = ?",
        (student_id, user_id)
    )
    if not cur.fetchone():
        conn.close()
        raise HTTPException(403, "Unauthorized student")

    saved = 0
    for f in frames:
        try:
            img = cv2.imdecode(
                np.frombuffer(base64.b64decode(f.split(",")[1]), np.uint8),
                cv2.IMREAD_COLOR
            )
            
            if img is not None:
                # Convert BGR to RGB and preprocess
                img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
                img = preprocess_image(img)
                
                if img is not None:
                    faces = engine.model.get(img)
                    if not faces:
                        continue

                    emb = faces[0].embedding.tolist()
                    cur.execute(
                        "INSERT INTO face_embeddings (user_id, student_id, embedding) VALUES (?, ?, ?)",
                        (user_id, student_id, json.dumps(emb))
                    )
                    saved += 1
        except Exception as e:
            print(f"Error in frame processing: {e}")
            pass

    conn.commit()
    conn.close()

    engine.load_embeddings()

    if saved == 0:
        raise HTTPException(400, "No face detected")

    return {"embeddings_saved": saved}
# GET student by id
@app.get("/api/students/{student_id}")
def get_student_by_id(student_id: str, request: Request):
    user_id = get_user_id(request)

    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    cur.execute(
        "SELECT id, name, email, institution FROM students WHERE id = ? AND user_id = ?",
        (student_id, user_id)
    )
    row = cur.fetchone()
    conn.close()

    if not row:
        raise HTTPException(404, "Student not found")

    return {
        "id": row[0],
        "name": row[1],
        "email": row[2],
        "institution": row[3]
    }


# UPDATE student
@app.put("/api/students/{student_id}")
def update_student(
    request: Request,
    student_id: str,
    payload: dict = Body(...)
):
    user_id = get_user_id(request)

    conn = sqlite3.connect(DB)
    cur = conn.cursor()

    cur.execute(
        "SELECT 1 FROM students WHERE id = ? AND user_id = ?",
        (student_id, user_id)
    )
    if not cur.fetchone():
        conn.close()
        raise HTTPException(403, "Unauthorized student")

    cur.execute(
        """
        UPDATE students
        SET name = ?, email = ?, institution = ?
        WHERE id = ? AND user_id = ?
        """,
        (
            payload.get("name"),
            payload.get("email"),
            payload.get("institution"),
            student_id,
            user_id
        )
    )

    conn.commit()
    conn.close()

    return {"status": "updated", "student_id": student_id}


# DELETE student
@app.delete("/api/students/{student_id}")
def delete_student(student_id: str, request: Request):
    user_id = get_user_id(request)

    conn = sqlite3.connect(DB)
    cur = conn.cursor()

    cur.execute(
        "SELECT 1 FROM students WHERE id = ? AND user_id = ?",
        (student_id, user_id)
    )
    if not cur.fetchone():
        conn.close()
        raise HTTPException(403, "Unauthorized student")

    cur.execute(
        "DELETE FROM students WHERE id = ? AND user_id = ?",
        (student_id, user_id)
    )
    cur.execute("DELETE FROM face_embeddings WHERE student_id = ?", (student_id,))
    cur.execute("DELETE FROM attendance WHERE student_id = ?", (student_id,))

    conn.commit()
    conn.close()

    return {"status": "deleted", "student_id": student_id}

# =========================
# STATS
# =========================
@app.get("/api/stats")
def stats(request: Request):
    user_id = get_user_id(request)
    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    cur.execute(
        "SELECT COUNT(*) FROM students WHERE user_id = ?",
        (user_id,)
    )
    students = cur.fetchone()[0]
    cur.execute(
        "SELECT COUNT(*) FROM attendance WHERE user_id = ? AND DATE(timestamp)=DATE('now')",
        (user_id,)
    )
    today = cur.fetchone()[0]
    conn.close()
    return {"students": students, "today_attendance": today}

@app.get("/api/attendance/today")
def today_attendance(request: Request):
    user_id = get_user_id(request)
    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    cur.execute("""
        SELECT s.name, a.timestamp, a.camera_id
        FROM attendance a
        JOIN students s ON s.id = a.student_id
        WHERE a.user_id = ?
          AND DATE(a.timestamp)=DATE('now')
    """, (user_id,))
    rows = cur.fetchall()
    conn.close()
    return rows

# =========================
# EDGE SYNC
# =========================
@app.get("/api/attendance")
def get_all_attendance(request: Request):
    print("📂 USING DB FILE:", DB)

    user_id = get_user_id(request)

    conn = sqlite3.connect(DB)
    cur = conn.cursor()

    cur.execute("""
        SELECT
            a.id,
            a.student_id,
            s.name,
            a.confidence,
            a.timestamp,
            a.camera_id
        FROM attendance a
        JOIN students s
          ON CAST(s.id AS TEXT) = CAST(a.student_id AS TEXT)
        WHERE a.user_id = ?
        ORDER BY a.timestamp DESC
    """, (user_id,))

    rows = cur.fetchall()
    conn.close()

    print("AUDIT LOG ROWS =", rows)  # 👈 TEMP DEBUG

    return [
        {
            "id": r[0],
            "studentId": r[1],
            "personName": r[2],
            "confidence": r[3],
            "timestamp": r[4],
            "deviceId": r[5]
        }
        for r in rows
    ]

@app.get("/api/attendance/debug")
def debug_attendance():
    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    cur.execute("""
        SELECT id, user_id, student_id, confidence, timestamp, camera_id
        FROM attendance
    """)
    rows = cur.fetchall()
    conn.close()
    return rows

@app.get("/api/students/{student_id}")
def get_student_by_id(student_id: str, request: Request):
    user_id = get_user_id(request)

    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    cur.execute(
        "SELECT id, name, email, institution FROM students WHERE id = ? AND user_id = ?",
        (student_id, user_id)
    )
    row = cur.fetchone()
    conn.close()

    if not row:
        raise HTTPException(404, "Student not found")

    return {
        "id": row[0],
        "name": row[1],
        "email": row[2],
        "institution": row[3]
    }


@app.post("/api/attendance/sync")
def sync_attendance(payload: dict, request: Request):
    user_id = get_user_id(request)
    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    cur.execute("""
        SELECT 1 FROM attendance
        WHERE student_id=? AND user_id=? AND DATE(timestamp)=DATE(?)
    """, (
        payload["student_id"],
        user_id,
        payload["timestamp"]
    ))

    if cur.fetchone():
        return {"status": "exists"}

    cur.execute("""
        INSERT INTO attendance (user_id, student_id, confidence, timestamp, camera_id)
        VALUES (?, ?, ?, ?, ?)
    """, (
        user_id,
        payload["student_id"],
        payload["confidence"],
        payload["timestamp"],
        payload["camera_id"]
    ))

    conn.commit()
    conn.close()
    return {"status": "synced"}

@app.get("/api/attendance/latest/{student_id}")
def latest_confidence(student_id: str, request: Request):
    user_id = get_user_id(request)
    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    cur.execute("""
        SELECT confidence
        FROM attendance
        WHERE student_id = ?
          AND user_id = ?
        ORDER BY timestamp DESC
        LIMIT 1
    """, (student_id, user_id))
    row = cur.fetchone()
    conn.close()
    return {"confidence": row[0] if row else None}

def calibrated_confidence(sim):
    # Much more generous confidence scaling
    if sim < 0.45:  # Lower threshold further
        return 0.0
    elif sim < 0.65:
        return round(0.6 + (sim - 0.45) * 2.0, 3)  # Higher base
    elif sim < 0.80:
        return round(0.8 + (sim - 0.65) * 1.5, 3)  # Steeper curve
    else:
        return round(min(sim * 1.3, 1.0), 3)  # Cap at 1.0


# =========================
# WEBSOCKET — LIVE ATTENDANCE (FIXED VERSION)
# =========================
@app.websocket("/ws/attendance")
async def ws_attendance(
    ws: WebSocket,
    camera_id: str = Query(...),
    user_id: str = Query(...)
):
    print(f"🔌 WebSocket connection attempt: camera_id={camera_id}, user_id={user_id}")
    
    # First accept the connection, then validate
    await ws.accept()
    
    if not user_id or user_id.lower() in ["null", "undefined", "none"]:
        print("❌ No user_id provided in query params")
        await ws.close(code=1008)
        return
    
    # Verify user exists
    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    cur.execute("SELECT 1 FROM users WHERE id = ?", (user_id,))
    if not cur.fetchone():
        conn.close()
        print(f"❌ User {user_id} not found in database")
        await ws.close(code=1008)
        return
    conn.close()
    
    print(f"✅ User verified: {user_id}")
    
    try:
        engine = FaceEngine(user_id)
        engine.load_model()
        engine.load_embeddings()
    except Exception as e:
        print(f"❌ Error loading face engine: {e}")
        await ws.close(code=1011)
        return

    upsert_device(camera_id, user_id, "ONLINE")
    print(f"✅ Device {camera_id} marked ONLINE")

    try:
        while True:
            data = await ws.receive_text()
            msg = json.loads(data)
            print(f"📨 Received message from {camera_id}")
            
            # Check if message has 'frame' key
            if "frame" not in msg:
                print(f"⚠️ Message without 'frame' key received: {msg.keys() if isinstance(msg, dict) else 'not a dict'}")
                # Send an empty response to keep connection alive
                await ws.send_json({"matches": []})
                continue
            
            try:
                # Split the base64 string if it has a data URL prefix
                frame_data = msg["frame"]
                if ',' in frame_data:
                    frame_data = frame_data.split(',')[1]
                
                img_bytes = base64.b64decode(frame_data)
                nparr = np.frombuffer(img_bytes, np.uint8)

                img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

                if img is not None:
                    # Convert BGR to RGB and preprocess
                    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
                    img = preprocess_image(img)
                    
                    if img is None:
                        print("❌ Image preprocessing failed")
                        await ws.send_json({"matches": []})
                        continue
                    
                faces = engine.model.get(img)
                matches = []
                
                print(f"🔍 Found {len(faces)} faces")

                for face in faces:
                    best_id, best_conf = None, 0
                    for sid, embs in engine.embeddings.items():
                        for e in embs:
                            sim = cosine(face.embedding, e)
                            # Add multiple thresholds with different weights
                            if sim > 0.70:  # Very confident match
                                sim = sim * 1.1
                            elif sim > 0.60:  # Confident match
                                sim = sim * 1.05
                                
                            if sim > best_conf:
                                best_id, best_conf = sid, sim

                    # Lower the threshold for detection
                    if best_conf > 0.30:  # Reduced from 0.55 to 0.48
                        key = f"{best_id}_{datetime.now().date()}"
                        if key not in engine.marked_today:
                            engine.marked_today.add(key)
                            conn = sqlite3.connect(DB)
                            conn.execute(
                                """
                                INSERT INTO attendance
                                (user_id, student_id, confidence, timestamp, camera_id)
                                VALUES (?, ?, ?, ?, ?)
                                """,
                                (
                                    user_id,
                                    best_id,
                                    calibrated_confidence(best_conf),
                                    datetime.now().isoformat(),
                                    camera_id
                                )
                            )
                            conn.commit()
                            conn.close()
                            print(f"✅ Marked attendance for {best_id} with similarity {best_conf:.3f} -> confidence {calibrated_confidence(best_conf):.3f}")

                        conn = sqlite3.connect(DB)
                        cur = conn.cursor()
                        cur.execute(
                            "SELECT name FROM students WHERE id = ? AND user_id = ?",
                            (best_id, user_id)
                        )
                        row = cur.fetchone()
                        conn.close()

                        student_name = row[0] if row else best_id

                        matches.append({
                            "student_id": best_id,
                            "student_name": student_name,   # ✅ THIS IS THE FIX
                            "confidence": calibrated_confidence(best_conf),
                            "bbox": face.bbox.astype(int).tolist()
                        })

                await ws.send_json({"matches": matches})
                print(f"📤 Sent {len(matches)} matches back")
                
            except Exception as e:
                print(f"❌ Error processing frame: {e}")
                await ws.send_json({"matches": []})

    except WebSocketDisconnect:
        print(f"❌ WebSocket disconnected for {camera_id}")
        upsert_device(camera_id, user_id, "OFFLINE")
    except Exception as e:
        print(f"❌ Error in WebSocket: {e}")
        upsert_device(camera_id, user_id, "OFFLINE")

@app.get("/api/devices")
def get_devices(request: Request):
    user_id = get_user_id(request)
    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    cur.execute(
        "SELECT id, last_seen, status FROM devices WHERE user_id = ?",
        (user_id,)
    )
    rows = cur.fetchall()
    conn.close()

    return [
        {
            "id": r[0],
            "lastSeen": r[1],
            "status": r[2]
        }
        for r in rows
    ]
@app.post("/api/devices")
def register_device(payload: dict, request: Request):
    user_id = get_user_id(request)

    device_id = payload.get("id")
    if not device_id:
        raise HTTPException(400, "Device id required")

    conn = sqlite3.connect(DB)
    conn.execute("""
        INSERT OR IGNORE INTO devices (id, user_id, last_seen, status)
        VALUES (?, ?, ?, ?)
    """, (
        device_id,
        user_id,
        datetime.now().isoformat(),
        "OFFLINE"
    ))
    conn.commit()
    conn.close()

    return {"status": "registered", "device_id": device_id}
@app.delete("/api/devices/{device_id}")
def delete_device(device_id: str, request: Request):
    user_id = get_user_id(request)

    conn = sqlite3.connect(DB)
    cur = conn.cursor()

    # Authorization: device must belong to user
    cur.execute(
        "SELECT 1 FROM devices WHERE id = ? AND user_id = ?",
        (device_id, user_id)
    )
    if not cur.fetchone():
        conn.close()
        raise HTTPException(404, "Device not found")

    cur.execute(
        "DELETE FROM devices WHERE id = ? AND user_id = ?",
        (device_id, user_id)
    )

    conn.commit()
    conn.close()

    return {"status": "deleted", "device_id": device_id}

def hash_password(pw: str):
    salt = os.environ.get("PW_SALT", "static_salt")
    return hashlib.sha256((pw + salt).encode()).hexdigest()

@app.post("/api/auth/signup")
def signup(
    name: str = Form(...),
    email: str = Form(...),
    password: str = Form(...)
):
    conn = sqlite3.connect(DB)
    cur = conn.cursor()

    uid = str(uuid.uuid4())
    try:
        cur.execute("""
            INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (
            uid,
            name,
            email,
            hash_password(password),
            "ADMIN",
            "LOCAL",
            datetime.now().isoformat()
        ))
        conn.commit()
    except sqlite3.IntegrityError:
        raise HTTPException(400, "Email already registered")
    finally:
        conn.close()

    return {
        "id": uid,
        "name": name.upper(),
        "email": email,
        "role": "ADMIN",
        "avatar": f"https://api.dicebear.com/7.x/initials/svg?seed={email}",
        "authProvider": "LOCAL",
        "sessionStartedAt": int(datetime.now().timestamp() * 1000)
    }

# =========================
# RUN
# =========================
if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
