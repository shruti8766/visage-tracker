"""
VisageTrack Firebase Cloud Function (Gen 2)
Lightweight startup - all heavy imports moved to request handlers
"""

import os
import json
import base64
import hashlib
import uuid
from datetime import datetime
from collections import defaultdict
from typing import Optional

from flask import Flask, request, jsonify
from firebase_functions import https_fn
from firebase_admin import initialize_app, firestore

print("✅ [STARTUP] Core imports loaded")

# =========================
# FIREBASE INITIALIZATION
# =========================
try:
    initialize_app()
    print("✅ [STARTUP] Firebase app initialized")
except ValueError:
    print("✅ [STARTUP] Firebase app already initialized")

# Lazy Firestore client
_db = None

def get_db():
    """Lazy initialization of Firestore client"""
    global _db
    if _db is None:
        _db = firestore.client()
        print("✅ [DB] Firestore client initialized")
    return _db

GOOGLE_CLIENT_ID = "42407498438-n1kevj9aap56957roc3p5qbr7r2bviqj.apps.googleusercontent.com"
FIRESTORE_ROOT = "attendance_apps"

print("✅ [STARTUP] Configuration loaded")

# =========================
# FLASK APP (lightweight)
# =========================
app = Flask(__name__)

@app.after_request
def add_cors_headers(response):
    """Add CORS headers to all responses"""
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, X-User-Id, Accept"
    return response

print("✅ [STARTUP] Flask app created")

# =========================
# UTILITY FUNCTIONS
# =========================

def get_user_id_from_request(req) -> Optional[str]:
    """Extract user ID from X-User-Id header"""
    user_id = req.headers.get("X-User-Id")
    if not user_id or user_id in ("null", "undefined"):
        return None
    return user_id

# =========================
# SIMPLE HEALTH CHECK (no heavy imports)
# =========================

@app.route("/health", methods=["GET"])
def health():
    """Instant health check - no dependencies"""
    return jsonify({"status": "ok", "timestamp": datetime.now().isoformat()}), 200

@app.route("/test", methods=["GET", "POST", "OPTIONS"])
def test():
    """Simple test endpoint"""
    if request.method == "OPTIONS":
        return jsonify({"ok": True}), 200
    return jsonify({"status": "ok", "method": request.method}), 200
insightface_module = None

# =========================
# FIREBASE CONFIGURATION
# =========================
# Initialize Firebase app (uses service account from environment)
try:
    initialize_app()
except ValueError:
    pass  # App already initialized

# Initialize Firestore client (lazy initialization)
_db = None

def get_db():
    """Lazy initialization of Firestore client"""
    global _db
    if _db is None:
        _db = firestore.client()
    return _db

GOOGLE_CLIENT_ID = "42407498438-n1kevj9aap56957roc3p5qbr7r2bviqj.apps.googleusercontent.com"
FIRESTORE_ROOT = "attendance_apps"

# =========================
# UTILITY FUNCTIONS
# =========================
def hash_password(pw: str):
    salt = os.environ.get("PW_SALT", "static_salt")
    return hashlib.sha256((pw + salt).encode()).hexdigest()


def get_user_id_from_request(req: FlaskRequest) -> str:
    user_id = req.headers.get("X-User-Id")
    if not user_id or user_id == "null" or user_id == "undefined":
        return None
    return user_id



def cosine(a, b):
    np_module = _ensure_numpy()
    return np_module.dot(a, b) / (np_module.linalg.norm(a) * np_module.linalg.norm(b))


def preprocess_image(img):
    """Preprocess image for better face recognition"""
    cv2_module = _ensure_cv2()
    np_module = _ensure_numpy()
    
    if img is None:
        return None
    
    # Convert to RGB (if needed)
    if len(img.shape) == 2:  # Grayscale
        img = cv2_module.cvtColor(img, cv2_module.COLOR_GRAY2RGB)
    elif img.shape[2] == 4:  # RGBA
        img = cv2_module.cvtColor(img, cv2_module.COLOR_RGBA2RGB)
    
    # Enhance contrast
    lab = cv2_module.cvtColor(img, cv2_module.COLOR_RGB2LAB)
    l, a, b = cv2_module.split(lab)
    clahe = cv2_module.createCLAHE(clipLimit=2.0, tileGridSize=(8,8))
    l = clahe.apply(l)
    lab = cv2_module.merge((l, a, b))
    img = cv2_module.cvtColor(lab, cv2_module.COLOR_LAB2RGB)
    
    # Sharpen slightly
    kernel = np_module.array([[-1,-1,-1], [-1,9,-1], [-1,-1,-1]])
    img = cv2_module.filter2D(img, -1, kernel)
    
    return img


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
# FACE RECOGNITION ENGINE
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
            insightface_module = _ensure_insightface()
            self.model = insightface_module.app.FaceAnalysis(
                name="buffalo_l",
                providers=["CPUExecutionProvider"]
            )
            self.model.prepare(ctx_id=-1, det_size=(640, 640))

    def load_embeddings(self):
        """Load embeddings from Firestore for the current user"""
        if self.loaded:
            return
        
        try:
            np_module = _ensure_numpy()
            # Get all face embeddings from Firestore subcollection
            embeddings_ref = get_db().collection(FIRESTORE_ROOT).document(self.user_id).collection("face_embeddings")
            docs = embeddings_ref.stream()
            
            self.embeddings.clear()
            for doc in docs:
                data = doc.to_dict()
                student_id = data.get("student_id")
                embedding_list = data.get("embedding", [])
                if student_id and embedding_list:
                    self.embeddings[student_id].append(np_module.array(embedding_list))
            
            self.loaded = True
            print(f"✅ Loaded {sum(len(v) for v in self.embeddings.values())} embeddings for {len(self.embeddings)} students")
        except Exception as e:
            print(f"❌ Error loading embeddings: {e}")
            self.loaded = True


# =========================
# FLASK APPLICATION
# =========================
app = Flask(__name__)

# CORS Configuration
CORS(app, 
    resources={r"/*": {
        "origins": ["*"],
        "allow_headers": ["Content-Type", "X-User-Id", "Accept"],
        "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        "supports_credentials": False,
        "expose_headers": ["Content-Type"]
    }},
    intercept_exceptions=True,
    automatic_options=True
)


@app.after_request
def add_cors_headers(response):
    """Ensure all responses have proper CORS headers"""
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, X-User-Id, Accept"
    response.headers["Access-Control-Max-Age"] = "3600"
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin-allow-popups"
    response.headers["Cross-Origin-Embedder-Policy"] = "unsafe-none"
    return response


@app.errorhandler(Exception)
def handle_error(error):
    """Global error handler with CORS headers"""
    print(f"❌ ERROR: {error}")
    response = jsonify({"error": str(error)})
    response.headers["Access-Control-Allow-Origin"] = "*"
    return response, 500


# Health check endpoint
@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "healthy", "timestamp": datetime.now().isoformat()})


# Simple test endpoint for CORS
@app.route("/test", methods=["GET", "POST", "OPTIONS"])
def test():
    if request.method == "OPTIONS":
        return jsonify({"ok": True}), 200
    return jsonify({"status": "ok", "method": request.method, "timestamp": datetime.now().isoformat()})


# Error handlers
@app.errorhandler(404)
def not_found(e):
    return jsonify({"error": "Not found"}), 404

@app.errorhandler(500)
def internal_error(e):
    print(f"Internal error: {e}")
    return jsonify({"error": "Internal server error"}), 500


# =========================
# SECTION 1: AUTHENTICATION ENDPOINTS
# =========================

@app.route("/signup", methods=["POST"])
def signup():
    data = request.form or request.get_json()
    name = data.get("name", "").strip().upper()
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    try:
        # Check if email already exists
        users_ref = get_db().collection(FIRESTORE_ROOT)
        query = users_ref.where("email", "==", email)
        docs = list(query.stream())
        
        if docs:
            return jsonify({"error": "Email already registered"}), 400

        # Create new user document
        uid = str(uuid.uuid4())
        user_doc = {
            "name": name,
            "email": email,
            "password_hash": hash_password(password),
            "role": "ADMIN",
            "provider": "LOCAL",
            "created_at": datetime.now().isoformat()
        }
        
        get_db().collection(FIRESTORE_ROOT).document(uid).set(user_doc)

        return jsonify({
            "id": uid,
            "name": name,
            "email": email,
            "role": "ADMIN",
            "avatar": f"https://api.dicebear.com/7.x/initials/svg?seed={email}",
            "authProvider": "LOCAL",
            "sessionStartedAt": int(datetime.now().timestamp() * 1000)
        })
    except Exception as e:
        print(f"Signup error: {e}")
        return jsonify({"error": "Signup failed"}), 500


@app.route("/login", methods=["POST"])
def login():
    data = request.form or request.get_json()
    email = data.get("email", "").lower()
    password = data.get("password", "")

    try:
        # Query user by email
        users_ref = get_db().collection(FIRESTORE_ROOT)
        query = users_ref.where("email", "==", email)
        docs = list(query.stream())

        if not docs:
            return jsonify({"error": "Invalid credentials"}), 401

        user_doc = docs[0]
        user_data = user_doc.to_dict()

        if user_data.get("provider") == "GOOGLE":
            return jsonify({"error": "Use Google Sign-In"}), 400

        if user_data.get("password_hash") != hash_password(password):
            return jsonify({"error": "Invalid credentials"}), 401

        return jsonify({
            "id": user_doc.id,
            "name": user_data.get("name", "").upper(),
            "email": email,
            "role": user_data.get("role", "ADMIN"),
            "avatar": f"https://api.dicebear.com/7.x/initials/svg?seed={email}",
            "authProvider": user_data.get("provider", "LOCAL"),
            "sessionStartedAt": int(datetime.now().timestamp() * 1000)
        })
    except Exception as e:
        print(f"Login error: {e}")
        return jsonify({"error": "Login failed"}), 500


@app.route("/google", methods=["POST"])
def google_auth():
    payload = request.get_json()
    
    try:
        info = id_token.verify_oauth2_token(
            payload["token"],
            grequests.Request(),
            GOOGLE_CLIENT_ID,
            clock_skew_in_seconds=10
        )
    except Exception:
        return jsonify({"error": "Invalid Google token"}), 401

    uid = info["sub"]
    email = info["email"].lower()
    google_name = info.get("name", email.split("@")[0]).strip().upper()
    google_avatar = info.get("picture")

    try:
        # Check if user already exists
        user_ref = get_db().collection(FIRESTORE_ROOT).document(uid)
        user_doc = user_ref.get()

        if user_doc.exists:
            user_data = user_doc.to_dict()
            stored_name = user_data.get("name")
            provider = user_data.get("provider")
        else:
            # Create new Google user
            stored_name = google_name
            provider = "GOOGLE"
            user_doc_data = {
                "name": stored_name,
                "email": email,
                "password_hash": None,
                "role": "ADMIN",
                "provider": "GOOGLE",
                "created_at": datetime.now().isoformat()
            }
            user_ref.set(user_doc_data)

        avatar = google_avatar or f"https://api.dicebear.com/7.x/initials/svg?seed={email}"

        return jsonify({
            "id": uid,
            "name": stored_name.upper(),
            "email": email,
            "role": "ADMIN",
            "avatar": avatar,
            "authProvider": provider,
            "sessionStartedAt": int(datetime.now().timestamp() * 1000)
        })
    except Exception as e:
        print(f"Google auth error: {e}")
        return jsonify({"error": "Auth failed"}), 500


@app.route("/user", methods=["PUT"])
def update_user():
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    updates = request.get_json()

    try:
        user_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
        user_doc = user_ref.get()

        if not user_doc.exists:
            return jsonify({"error": "User not found"}), 404

        user_data = user_doc.to_dict()
        current_email = user_data.get("email")
        provider = user_data.get("provider")

        update_payload = {}

        if "name" in updates:
            new_name = updates["name"]
            if isinstance(new_name, str):
                new_name = new_name.strip().upper()
                if new_name:
                    update_payload["name"] = new_name

        if "email" in updates and updates["email"] is not None:
            if provider == "GOOGLE":
                return jsonify({"error": "Cannot change email for Google-authenticated accounts"}), 400

            new_email = updates["email"]
            if isinstance(new_email, str):
                new_email = new_email.strip().lower()
                if new_email and new_email != current_email.lower():
                    # Check if new email already exists
                    query = get_db().collection(FIRESTORE_ROOT).where("email", "==", new_email)
                    if list(query.stream()):
                        return jsonify({"error": "Email already in use"}), 409
                    update_payload["email"] = new_email

        if "password" in updates and updates["password"] is not None and str(updates["password"]).strip() != "":
            if provider != "LOCAL":
                return jsonify({"error": "Password changes not allowed for Google accounts"}), 400
            update_payload["password_hash"] = hash_password(updates["password"])

        if not update_payload:
            return jsonify({"status": "no_changes"})

        user_ref.update(update_payload)
        return jsonify({"status": "updated"})
    except Exception as e:
        print(f"Update user error: {e}")
        return jsonify({"error": "Update failed"}), 500


# =========================
# SECTION 2: STUDENT MANAGEMENT ENDPOINTS
# =========================

@app.route("/register", methods=["POST"])
def register_student():
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    data = request.form or request.get_json()
    student_id = data.get("student_id")
    name = data.get("name")
    email = data.get("email")
    institution = data.get("institution")

    try:
        # Check if student already exists
        student_ref = get_db().collection(FIRESTORE_ROOT).document(user_id).collection("students").document(student_id)
        if student_ref.get().exists:
            return jsonify({"error": "Student already exists"}), 409

        # Create student document
        student_data = {
            "name": name,
            "email": email,
            "institution": institution
        }
        student_ref.set(student_data)

        return jsonify({"status": "registered"})
    except Exception as e:
        print(f"Register student error: {e}")
        return jsonify({"error": "Registration failed"}), 500


@app.route("/students", methods=["GET"])
def get_students():
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    try:
        students_ref = get_db().collection(FIRESTORE_ROOT).document(user_id).collection("students")
        docs = students_ref.stream()

        students = []
        for doc in docs:
            data = doc.to_dict()
            students.append({
                "id": doc.id,
                "name": data.get("name"),
                "email": data.get("email"),
                "institution": data.get("institution")
            })

        return jsonify(students)
    except Exception as e:
        print(f"Get students error: {e}")
        return jsonify({"error": "Failed to fetch students"}), 500


@app.route("/students/<student_id>", methods=["GET"])
def get_student_by_id(student_id):
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    try:
        student_ref = get_db().collection(FIRESTORE_ROOT).document(user_id).collection("students").document(student_id)
        student_doc = student_ref.get()

        if not student_doc.exists:
            return jsonify({"error": "Student not found"}), 404

        data = student_doc.to_dict()
        return jsonify({
            "id": student_doc.id,
            "name": data.get("name"),
            "email": data.get("email"),
            "institution": data.get("institution")
        })
    except Exception as e:
        print(f"Get student error: {e}")
        return jsonify({"error": "Failed to fetch student"}), 500


@app.route("/students/<student_id>", methods=["PUT"])
def update_student(student_id):
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    payload = request.get_json()

    try:
        student_ref = get_db().collection(FIRESTORE_ROOT).document(user_id).collection("students").document(student_id)
        if not student_ref.get().exists:
            return jsonify({"error": "Unauthorized student"}), 403

        update_payload = {
            "name": payload.get("name"),
            "email": payload.get("email"),
            "institution": payload.get("institution")
        }
        student_ref.update(update_payload)

        return jsonify({"status": "updated", "student_id": student_id})
    except Exception as e:
        print(f"Update student error: {e}")
        return jsonify({"error": "Update failed"}), 500


@app.route("/students/<student_id>", methods=["DELETE"])
def delete_student(student_id):
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    try:
        app_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
        
        # Delete student document
        app_ref.collection("students").document(student_id).delete()
        
        # Delete all face embeddings for this student
        embeddings = app_ref.collection("face_embeddings").where("student_id", "==", student_id).stream()
        for emb_doc in embeddings:
            emb_doc.reference.delete()
        
        # Delete all attendance records for this student
        attendance = app_ref.collection("attendance").where("student_id", "==", student_id).stream()
        for att_doc in attendance:
            att_doc.reference.delete()

        return jsonify({"status": "deleted", "student_id": student_id})
    except Exception as e:
        print(f"Delete student error: {e}")
        return jsonify({"error": "Delete failed"}), 500


# =========================
# SECTION 3: FACE ENROLLMENT ENDPOINTS
# =========================

@app.route("/enroll-face", methods=["POST"])
def enroll_face():
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    payload = request.get_json()
    student_id = payload.get("student_id")
    frames = payload.get("frames", [])

    try:
        # Check if student exists
        student_ref = get_db().collection(FIRESTORE_ROOT).document(user_id).collection("students").document(student_id)
        if not student_ref.get().exists:
            return jsonify({"error": "Unauthorized student"}), 403

        engine = FaceEngine(user_id)
        engine.load_model()

        saved = 0
        embeddings_ref = get_db().collection(FIRESTORE_ROOT).document(user_id).collection("face_embeddings")

        for f in frames:
            try:
                img = cv2.imdecode(
                    np.frombuffer(base64.b64decode(f.split(",")[1]), np.uint8),
                    cv2.IMREAD_COLOR
                )
                
                if img is not None:
                    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
                    img = preprocess_image(img)
                    
                    if img is not None:
                        faces = engine.model.get(img)
                        if not faces:
                            continue

                        emb = faces[0].embedding.tolist()
                        embedding_doc = {
                            "student_id": student_id,
                            "embedding": emb,
                            "created_at": datetime.now().isoformat()
                        }
                        embeddings_ref.document(str(uuid.uuid4())).set(embedding_doc)
                        saved += 1
            except Exception as e:
                print(f"Error in frame processing: {e}")
                pass

        engine.load_embeddings()

        if saved == 0:
            return jsonify({"error": "No face detected"}), 400

        return jsonify({"embeddings_saved": saved})
    except Exception as e:
        print(f"Enroll face error: {e}")
        return jsonify({"error": "Enrollment failed"}), 500


# =========================
# SECTION 4: ATTENDANCE ENDPOINTS
# =========================

@app.route("/attendance", methods=["GET"])
def get_all_attendance():
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    try:
        app_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
        attendance_docs = app_ref.collection("attendance").order_by("timestamp", direction=firestore.Query.DESCENDING).stream()

        result = []
        for att_doc in attendance_docs:
            att_data = att_doc.to_dict()
            student_id = att_data.get("student_id")
            
            # Get student name
            student_ref = app_ref.collection("students").document(student_id)
            student_doc = student_ref.get()
            student_name = student_doc.to_dict().get("name", "Unknown") if student_doc.exists else "Unknown"
            
            result.append({
                "id": att_doc.id,
                "studentId": student_id,
                "personName": student_name,
                "confidence": att_data.get("confidence"),
                "timestamp": att_data.get("timestamp"),
                "deviceId": att_data.get("camera_id")
            })

        return jsonify(result)
    except Exception as e:
        print(f"Get attendance error: {e}")
        return jsonify({"error": "Failed to fetch attendance"}), 500


@app.route("/attendance/today", methods=["GET"])
def today_attendance():
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    try:
        from datetime import date
        today = date.today().isoformat()
        
        app_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
        attendance_docs = app_ref.collection("attendance").stream()

        result = []
        for att_doc in attendance_docs:
            att_data = att_doc.to_dict()
            timestamp = att_data.get("timestamp", "")
            if timestamp.startswith(today):
                student_id = att_data.get("student_id")
                student_doc = app_ref.collection("students").document(student_id).get()
                student_name = student_doc.to_dict().get("name", "Unknown") if student_doc.exists else "Unknown"
                
                result.append([
                    student_name,
                    timestamp,
                    att_data.get("camera_id")
                ])

        return jsonify(result)
    except Exception as e:
        print(f"Today attendance error: {e}")
        return jsonify({"error": "Failed to fetch today attendance"}), 500


@app.route("/attendance/latest/<student_id>", methods=["GET"])
def latest_confidence(student_id):
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    try:
        app_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
        attendance_docs = app_ref.collection("attendance").where("student_id", "==", student_id).order_by("timestamp", direction=firestore.Query.DESCENDING).limit(1).stream()
        
        docs = list(attendance_docs)
        if docs:
            confidence = docs[0].to_dict().get("confidence")
            return jsonify({"confidence": confidence})
        else:
            return jsonify({"confidence": None})
    except Exception as e:
        print(f"Latest confidence error: {e}")
        return jsonify({"confidence": None})


@app.route("/attendance/sync", methods=["POST"])
def sync_attendance():
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    payload = request.get_json()
    student_id = payload.get("student_id")
    timestamp = payload.get("timestamp")

    try:
        from datetime import date
        today = date.fromisoformat(timestamp[:10])
        
        app_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
        
        # Check if attendance already exists for this student today
        attendance_docs = app_ref.collection("attendance").where("student_id", "==", student_id).stream()
        for att_doc in attendance_docs:
            att_timestamp = att_doc.to_dict().get("timestamp", "")
            if att_timestamp[:10] == today.isoformat():
                return jsonify({"status": "exists"})

        # Create new attendance record
        attendance_data = {
            "student_id": student_id,
            "confidence": payload.get("confidence"),
            "timestamp": timestamp,
            "camera_id": payload.get("camera_id")
        }
        app_ref.collection("attendance").document(str(uuid.uuid4())).set(attendance_data)

        return jsonify({"status": "synced"})
    except Exception as e:
        print(f"Sync attendance error: {e}")
        return jsonify({"error": "Sync failed"}), 500


@app.route("/attendance/debug", methods=["GET"])
def debug_attendance():
    try:
        # Debug endpoint - returns all attendance records (use with caution)
        all_apps = get_db().collection(FIRESTORE_ROOT).stream()
        result = []
        for app_doc in all_apps:
            attendance_docs = app_doc.reference.collection("attendance").stream()
            for att_doc in attendance_docs:
                att_data = att_doc.to_dict()
                result.append({
                    "id": att_doc.id,
                    "user_id": app_doc.id,
                    "student_id": att_data.get("student_id"),
                    "confidence": att_data.get("confidence"),
                    "timestamp": att_data.get("timestamp"),
                    "camera_id": att_data.get("camera_id")
                })
        return jsonify(result)
    except Exception as e:
        print(f"Debug error: {e}")
        return jsonify({"error": "Debug failed"}), 500


# =========================
# SECTION 5: STATISTICS ENDPOINTS
# =========================

@app.route("/stats", methods=["GET"])
def stats():
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    try:
        from datetime import date
        today = date.today().isoformat()
        
        app_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
        
        # Count students
        students = list(app_ref.collection("students").stream())
        student_count = len(students)
        
        # Count today's attendance
        attendance_docs = app_ref.collection("attendance").stream()
        today_count = 0
        for att_doc in attendance_docs:
            if att_doc.to_dict().get("timestamp", "").startswith(today):
                today_count += 1
        
        return jsonify({"students": student_count, "today_attendance": today_count})
    except Exception as e:
        print(f"Stats error: {e}")
        return jsonify({"students": 0, "today_attendance": 0})


# =========================
# SECTION 6: DEVICE MANAGEMENT ENDPOINTS
# =========================

@app.route("/devices", methods=["GET"])
def get_devices():
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    try:
        app_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
        devices_docs = app_ref.collection("devices").stream()

        devices = []
        for dev_doc in devices_docs:
            dev_data = dev_doc.to_dict()
            devices.append({
                "id": dev_doc.id,
                "lastSeen": dev_data.get("last_seen"),
                "status": dev_data.get("status")
            })

        return jsonify(devices)
    except Exception as e:
        print(f"Get devices error: {e}")
        return jsonify({"error": "Failed to fetch devices"}), 500


@app.route("/devices", methods=["POST"])
def register_device():
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    payload = request.get_json()
    device_id = payload.get("id")
    if not device_id:
        return jsonify({"error": "Device id required"}), 400

    try:
        app_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
        device_ref = app_ref.collection("devices").document(device_id)
        
        # Only create if doesn't exist
        if not device_ref.get().exists:
            device_data = {
                "last_seen": datetime.now().isoformat(),
                "status": "OFFLINE"
            }
            device_ref.set(device_data)

        return jsonify({"status": "registered", "device_id": device_id})
    except Exception as e:
        print(f"Register device error: {e}")
        return jsonify({"error": "Registration failed"}), 500


@app.route("/devices/<device_id>", methods=["DELETE"])
def delete_device(device_id):
    user_id = get_user_id_from_request(request)
    if not user_id:
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    try:
        app_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
        device_ref = app_ref.collection("devices").document(device_id)
        
        if not device_ref.get().exists:
            return jsonify({"error": "Device not found"}), 404

        device_ref.delete()
        return jsonify({"status": "deleted", "device_id": device_id})
    except Exception as e:
        print(f"Delete device error: {e}")
        return jsonify({"error": "Delete failed"}), 500


# =========================
# SECTION 5: FACE DETECTION (REST equivalent of /ws/attendance)
# =========================

@app.route("/process-frame", methods=["POST", "OPTIONS"])
def process_frame():
    """
    Process a single frame and return face matches
    FIREBASE-SAFE: Always returns valid response, prevents timeout
    """
    
    try:
        print("\n📥 process_frame() called")
        
        # Handle CORS preflight (shouldn't reach here, but safe)
        if request.method == "OPTIONS":
            print("✅ OPTIONS preflight")
            return jsonify({"ok": True}), 200
        
        # ===== VALIDATION =====
        user_id = get_user_id_from_request(request)
        if not user_id:
            print("❌ Missing X-User-Id header")
            return jsonify({"error": "Missing X-User-Id", "matches": []}), 401
        
        payload = request.get_json() or {}
        frame_data = payload.get("frame", "")
        device_id = payload.get("device_id", "PRIMARY_NODE_01")
        
        if not frame_data:
            print("⚠️  No frame data in request")
            return jsonify({"matches": []}), 200
        
        # Check frame size (base64 encoded)
        frame_size_kb = len(frame_data) / 1024
        print(f"📏 Frame size: {frame_size_kb:.1f} KB")
        
        if frame_size_kb > 1000:  # 1 MB max
            print("❌ Frame too large (>1 MB)")
            return jsonify({"matches": [], "error": "Frame too large"}), 200
        
        print(f"👤 User: {user_id} | Device: {device_id}")
        
        # ===== FACE DETECTION (wrapped tight) =====
        try:
            print("🔄 Loading CV2 and NumPy...")
            cv2_module = _ensure_cv2()
            np_module = _ensure_numpy()
            print("✅ Libraries loaded")
            
            # Decode frame
            print("🔄 Decoding frame...")
            if isinstance(frame_data, str) and ',' in frame_data:
                frame_data = frame_data.split(',')[1]
            
            img_bytes = base64.b64decode(frame_data)
            nparr = np_module.frombuffer(img_bytes, np_module.uint8)
            img = cv2_module.imdecode(nparr, cv2_module.IMREAD_COLOR)
            
            if img is None:
                print("❌ Image decode failed")
                return jsonify({"matches": []}), 200
            
            print(f"✅ Image decoded: {img.shape}")
            
            # Preprocess
            print("🔄 Preprocessing...")
            img = cv2_module.cvtColor(img, cv2_module.COLOR_BGR2RGB)
            img = preprocess_image(img)
            
            if img is None:
                print("❌ Preprocessing failed")
                return jsonify({"matches": []}), 200
            
            print("✅ Preprocessing done")
            
            # Load face engine
            print("🔄 Loading face engine...")
            engine = FaceEngine(user_id)
            engine.load_model()
            engine.load_embeddings()
            enrolled = len(engine.embeddings)
            print(f"✅ Face engine ready ({enrolled} students enrolled)")
            
            if enrolled == 0:
                print("⚠️  No students enrolled - returning empty matches")
                return jsonify({"matches": [], "note": "No students enrolled"}), 200
            
            # Detect faces
            print("🔍 Detecting faces...")
            faces = engine.model.get(img)
            print(f"✅ Found {len(faces)} face(s)")
            
            if len(faces) == 0:
                return jsonify({"matches": []}), 200
            
            # Match faces
            matches = []
            for idx, face in enumerate(faces):
                print(f"  📍 Face {idx+1}: comparing {len(engine.embeddings)} students...")
                best_id, best_conf = None, 0
                
                for student_id, embeddings_list in engine.embeddings.items():
                    for emb in embeddings_list:
                        try:
                            from scipy.spatial.distance import cosine
                            sim = 1 - cosine(face.embedding, emb)
                            if sim > best_conf:
                                best_id, best_conf = student_id, sim
                        except:
                            continue
                
                if best_conf > 0.30:
                    try:
                        student_ref = get_db().collection(FIRESTORE_ROOT).document(user_id).collection("students").document(best_id)
                        student_doc = student_ref.get()
                        student_name = student_doc.to_dict().get("name", best_id) if student_doc.exists else best_id
                    except:
                        student_name = best_id
                    
                    matches.append({
                        "student_id": best_id,
                        "student_name": student_name,
                        "confidence": float(min(best_conf, 1.0)),
                        "bbox": face.bbox.astype(int).tolist() if hasattr(face, 'bbox') else []
                    })
                    print(f"  ✅ MATCH: {student_name} ({best_conf:.3f})")
            
            # Save attendance
            for match in matches:
                try:
                    student_id = match["student_id"]
                    today = datetime.now().date().isoformat()
                    app_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
                    
                    existing = list(app_ref.collection("attendance")
                                   .where("student_id", "==", student_id)
                                   .stream())
                    
                    already_marked = any(doc.to_dict().get("timestamp", "").startswith(today) 
                                        for doc in existing)
                    
                    if not already_marked:
                        app_ref.collection("attendance").document(str(uuid.uuid4())).set({
                            "student_id": student_id,
                            "confidence": match["confidence"],
                            "timestamp": datetime.now().isoformat(),
                            "camera_id": device_id
                        })
                        print(f"  💾 Attendance saved: {student_id}")
                except Exception as e:
                    print(f"  ⚠️  Could not save attendance: {e}")
            
            print(f"✅ Returning {len(matches)} matches\n")
            return jsonify({"matches": matches}), 200
        
        except Exception as face_error:
            # Face detection error doesn't crash the function
            print(f"⚠️  Face detection error: {face_error}")
            import traceback
            traceback.print_exc()
            return jsonify({"matches": [], "note": "Face detection error"}), 200
    
    except Exception as e:
        # FINAL CATCH: Always return 200 with JSON
        print(f"❌ CRITICAL ERROR in process_frame: {e}")
        import traceback
        traceback.print_exc()
        print()
        return jsonify({"error": "Internal error", "matches": []}), 200


# =========================
# FIREBASE CLOUD FUNCTION EXPORT (ONLY ONE)
# =========================

# =========================
# FIREBASE CLOUD FUNCTION EXPORT (ONLY ONE)
# =========================

# CORS headers applied to EVERY response (Firebase level, before Flask)
CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-User-Id, Accept',
    'Access-Control-Max-Age': '3600',
    'Content-Type': 'application/json'
}

@https_fn.on_request()
def visage_api(req: https_fn.Request) -> https_fn.Response:
    """
    Firebase Cloud Function (Python HTTP trigger)
    HANDLES:
    - OPTIONS preflight requests (no Flask involved)
    - All paths through Flask
    - ALL errors with CORS headers (no 503 without CORS)
    """
    
    print(f"\n{'='*60}")
    print(f"📥 Request: {req.method} {req.path}")
    print(f"{'='*60}")
    
    try:
        # ===== STEP 1: Handle CORS preflight (OPTIONS) =====
        if req.method == 'OPTIONS':
            print("✅ OPTIONS preflight request")
            return https_fn.Response(
                response='',
                status=204,
                headers=CORS_HEADERS
            )
        
        # ===== STEP 2: Route /process-frame separately for logging =====
        if '/process-frame' in req.path:
            print("🎥 Processing frame request")
            # Add timing to catch slow responses
            import time
            start = time.time()
            
            # Call Flask through test_request_context
            with app.test_request_context(
                path=req.path,
                method=req.method,
                data=req.get_data(),
                headers=dict(req.headers),
                query_string=req.query_string.decode() if req.query_string else '',
                environ_base=req.environ
            ):
                flask_response = app.full_dispatch_request()
            
            elapsed = time.time() - start
            print(f"⏱️  Frame processing took {elapsed:.2f}s")
            
            response_body = flask_response.get_data(as_text=True)
            headers_dict = dict(flask_response.headers)
            headers_dict.update(CORS_HEADERS)
            
            return https_fn.Response(
                response=response_body,
                status=flask_response.status_code,
                headers=headers_dict
            )
        
        # ===== STEP 3: Route other requests through Flask =====
        print(f"📍 Routing to Flask: {req.path}")
        with app.test_request_context(
            path=req.path,
            method=req.method,
            data=req.get_data(),
            headers=dict(req.headers),
            query_string=req.query_string.decode() if req.query_string else '',
            environ_base=req.environ
        ):
            flask_response = app.full_dispatch_request()
        
        response_body = flask_response.get_data(as_text=True)
        headers_dict = dict(flask_response.headers)
        headers_dict.update(CORS_HEADERS)
        
        return https_fn.Response(
            response=response_body,
            status=flask_response.status_code,
            headers=headers_dict
        )
    
    except Exception as e:
        # ===== FINAL CATCH: ALWAYS return CORS headers =====
        print(f"\n❌ CRITICAL ERROR: {e}")
        import traceback
        traceback.print_exc()
        print(f"{'='*60}\n")
        
        return https_fn.Response(
            response=json.dumps({
                "error": "Internal Server Error",
                "type": type(e).__name__,
                "message": str(e)
            }),
            status=500,
            headers=CORS_HEADERS  # ← CRITICAL: Always return CORS headers
        )

