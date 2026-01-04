"""
VisageTrack Firebase Cloud Function
All Flask routes bundled under ONE @https_fn.on_request() function
Now using Firestore for data persistence instead of SQLite
"""

import os
import json
import base64
import hashlib
import uuid
from datetime import datetime
from collections import defaultdict
from typing import Optional

from flask import Flask, request, jsonify, Request as FlaskRequest
from flask_cors import CORS
from firebase_functions import https_fn, options
from google.oauth2 import id_token
from google.auth.transport import requests as grequests
from firebase_admin import initialize_app, firestore

# =========================
# LAZY IMPORTS FOR HEAVY LIBRARIES
# =========================
# These are imported on-demand to avoid cold start timeouts

def _ensure_numpy():
    """Lazy import numpy"""
    global np
    try:
        import numpy
        np = numpy
        return np
    except ImportError:
        raise ImportError("numpy not available")

def _ensure_cv2():
    """Lazy import cv2"""
    global cv2
    try:
        import cv2 as cv2_module
        cv2 = cv2_module
        return cv2
    except ImportError:
        raise ImportError("cv2 not available")

def _ensure_insightface():
    """Lazy import insightface"""
    global insightface_module
    try:
        import insightface
        insightface_module = insightface
        return insightface_module
    except ImportError:
        raise ImportError("insightface not available")

# Placeholder imports to avoid undefined variables
np = None
cv2 = None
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


# Global cache for FaceEngine instances (prevents reloading model on every request)
_face_engine_cache = {}
_engine_loading = {}  # Track which engines are currently loading

def get_cached_face_engine(user_id: str) -> FaceEngine:
    """Get or create a cached FaceEngine instance"""
    # If already cached and ready, return it
    if user_id in _face_engine_cache:
        engine = _face_engine_cache[user_id]
        # Reload embeddings if marked as stale (but don't fail the request)
        if not engine.loaded:
            print(f"🔄 Reloading embeddings for user {user_id}")
            try:
                engine.load_embeddings()
            except Exception as e:
                print(f"⚠️ Failed to reload embeddings, using cache: {e}")
                # Continue with cached embeddings instead of failing
        return engine
    
    # If currently loading, raise an exception to return error to client
    if _engine_loading.get(user_id, False):
        raise Exception("Face engine is still initializing. Please wait...")
    
    # Start loading the engine
    print(f"🆕 Creating new FaceEngine for user {user_id}")
    _engine_loading[user_id] = True
    
    try:
        engine = FaceEngine(user_id)
        print("📦 Loading insightface model (this may take 30-60 seconds on first load)...")
        engine.load_model()
        print("✅ Model loaded successfully")
        engine.load_embeddings()
        print(f"✅ Loaded embeddings for {len(engine.embeddings)} students")
        _face_engine_cache[user_id] = engine
        _engine_loading[user_id] = False
        return engine
    except Exception as e:
        _engine_loading[user_id] = False
        print(f"❌ Failed to create face engine: {e}")
        import traceback
        traceback.print_exc()
        raise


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
        "supports_credentials": False
    }},
    intercept_exceptions=False
)


@app.after_request
def add_cors_headers(response):
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin-allow-popups"
    response.headers["Cross-Origin-Embedder-Policy"] = "unsafe-none"
    return response


# Health check endpoint
@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "healthy", "timestamp": datetime.now().isoformat()})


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
    
    print(f"🔄 Enrolling face for student {student_id}, {len(frames)} frames received")

    try:
        # Ensure heavy libraries are loaded
        cv2_module = _ensure_cv2()
        np_module = _ensure_numpy()
        
        # Check if student exists
        student_ref = get_db().collection(FIRESTORE_ROOT).document(user_id).collection("students").document(student_id)
        if not student_ref.get().exists:
            return jsonify({"error": "Unauthorized student"}), 403

        engine = FaceEngine(user_id)
        engine.load_model()

        saved = 0
        embeddings_ref = get_db().collection(FIRESTORE_ROOT).document(user_id).collection("face_embeddings")

        for idx, f in enumerate(frames):
            try:
                # Decode base64 image
                if isinstance(f, str) and ',' in f:
                    f = f.split(',')[1]
                    
                img_bytes = base64.b64decode(f)
                nparr = np_module.frombuffer(img_bytes, np_module.uint8)
                img = cv2_module.imdecode(nparr, cv2_module.IMREAD_COLOR)
                
                if img is None:
                    print(f"⚠️ Frame {idx}: Failed to decode image")
                    continue
                
                img = cv2_module.cvtColor(img, cv2_module.COLOR_BGR2RGB)
                img = preprocess_image(img)
                
                if img is None:
                    print(f"⚠️ Frame {idx}: Preprocessing failed")
                    continue
                    
                faces = engine.model.get(img)
                if not faces:
                    print(f"⚠️ Frame {idx}: No face detected")
                    continue

                emb = faces[0].embedding.tolist()
                embedding_doc = {
                    "student_id": student_id,
                    "embedding": emb,
                    "created_at": datetime.now().isoformat()
                }
                embeddings_ref.document(str(uuid.uuid4())).set(embedding_doc)
                saved += 1
                print(f"✅ Frame {idx}: Face embedding saved")
            except Exception as e:
                print(f"❌ Error processing frame {idx}: {e}")
                import traceback
                traceback.print_exc()

        # Reload embeddings in the cached engine immediately
        if user_id in _face_engine_cache:
            print("🔄 Reloading embeddings in cached engine...")
            _face_engine_cache[user_id].loaded = False  # Mark for reload
            _face_engine_cache[user_id].load_embeddings()  # Reload immediately
            print(f"✅ Reloaded - now has {len(_face_engine_cache[user_id].embeddings)} students")

        if saved == 0:
            return jsonify({"error": "No face detected in any frame"}), 400

        print(f"✅ Enrollment complete: {saved} embeddings saved for student {student_id}")
        return jsonify({"embeddings_saved": saved})
    except Exception as e:
        print(f"❌ Enroll face error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": "Enrollment failed", "details": str(e)}), 500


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
        
        # Handle both millisecond timestamp and ISO string
        if isinstance(timestamp, (int, float)):
            # Millisecond timestamp from Date.now()
            dt = datetime.fromtimestamp(timestamp / 1000)
            today = dt.date()
        else:
            # ISO string format
            dt = datetime.fromisoformat(timestamp.replace('Z', '+00:00'))
            today = dt.date()
        
        app_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
        
        # Check if attendance already exists for this student today
        attendance_docs = app_ref.collection("attendance").where("student_id", "==", student_id).stream()
        for att_doc in attendance_docs:
            att_data = att_doc.to_dict()
            att_timestamp = att_data.get("timestamp", "")
            
            # Handle both timestamp formats
            if isinstance(att_timestamp, (int, float)):
                att_date = datetime.fromtimestamp(att_timestamp / 1000).date()
            else:
                att_date = datetime.fromisoformat(str(att_timestamp)[:10]).date()
            
            if att_date == today:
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
    """Process a single frame and return face matches - REST equivalent of WebSocket /ws/attendance"""
    
    # Handle CORS preflight
    if request.method == "OPTIONS":
        response = jsonify({"ok": True})
        response.headers.add('Access-Control-Allow-Origin', '*')
        response.headers.add('Access-Control-Allow-Headers', 'Content-Type, X-User-Id, Accept')
        response.headers.add('Access-Control-Allow-Methods', 'POST, OPTIONS')
        return response, 200
    
    print("🔍 Process frame called")
    
    user_id = get_user_id_from_request(request)
    if not user_id:
        print("❌ No user ID")
        return jsonify({"error": "Invalid or missing X-User-Id"}), 401

    try:
        payload = request.get_json()
        frame_data = payload.get("frame")
        device_id = payload.get("device_id", "PRIMARY_NODE_01")
        
        print(f"✅ Got request for device {device_id}, user {user_id}")
        
        if not frame_data:
            print("⚠️ No frame data")
            return jsonify({"matches": []}), 200

        # Try to load heavy libraries
        print("📦 Loading cv2...")
        try:
            cv2_module = _ensure_cv2()
            print("✅ cv2 loaded")
        except Exception as e:
            print(f"❌ cv2 load failed: {e}")
            return jsonify({"error": "OpenCV unavailable", "matches": []}), 200
        
        print("📦 Loading numpy...")
        try:
            np_module = _ensure_numpy()
            print("✅ numpy loaded")
        except Exception as e:
            print(f"❌ numpy load failed: {e}")
            return jsonify({"error": "NumPy unavailable", "matches": []}), 200

        # Decode frame
        print("🖼️ Decoding frame...")
        if isinstance(frame_data, str) and ',' in frame_data:
            frame_data = frame_data.split(',')[1]
        
        try:
            img_bytes = base64.b64decode(frame_data)
            nparr = np_module.frombuffer(img_bytes, np_module.uint8)
            img = cv2_module.imdecode(nparr, cv2_module.IMREAD_COLOR)
            print(f"✅ Frame decoded: {img.shape if img is not None else 'None'}")
        except Exception as e:
            print(f"❌ Frame decode error: {e}")
            return jsonify({"matches": []}), 200

        if img is None:
            print("❌ Failed to decode image")
            return jsonify({"matches": []}), 200

        # Preprocess image
        print("🔧 Preprocessing image...")
        img = cv2_module.cvtColor(img, cv2_module.COLOR_BGR2RGB)
        img = preprocess_image(img)
        
        if img is None:
            print("❌ Image preprocessing failed")
            return jsonify({"matches": []}), 200
        
        print("✅ Image preprocessed")

        # Load face engine (using cache to avoid reloading model every request)
        print("🤖 Getting cached face engine...")
        try:
            engine = get_cached_face_engine(user_id)
            print(f"✅ Face engine ready, {len(engine.embeddings)} students enrolled")
            
            # Check if there are any embeddings
            if len(engine.embeddings) == 0:
                print("⚠️ No face embeddings found for any students")
                return jsonify({"matches": [], "info": "No students enrolled yet"}), 200
                
        except Exception as e:
            error_msg = str(e)
            print(f"❌ Face engine error: {error_msg}")
            
            # Return helpful error messages
            if "initializing" in error_msg.lower():
                return jsonify({"error": "Face recognition is initializing, please wait 30 seconds...", "matches": []}), 200
            else:
                import traceback
                traceback.print_exc()
                return jsonify({"error": f"Face recognition unavailable: {error_msg}", "matches": []}), 200

        # Detect and match faces
        print("👤 Detecting faces...")
        faces = engine.model.get(img)
        matches = []
        
        print(f"🔍 Found {len(faces)} faces in frame")

        for face in faces:
            best_id, best_conf = None, 0
            
            # Compare against stored embeddings
            for student_id, embeddings_list in engine.embeddings.items():
                for emb in embeddings_list:
                    try:
                        # Calculate cosine similarity using custom function (no scipy needed)
                        sim = 1 - cosine(face.embedding, emb)
                        
                        if sim > best_conf:
                            best_id, best_conf = student_id, sim
                    except Exception as e:
                        print(f"Error comparing embeddings: {e}")
                        continue

            # Apply threshold (same as local version)
            if best_conf > 0.30:
                # Get student name for match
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
                
                print(f"✅ Face match: {best_id} ({student_name}) - confidence: {best_conf:.3f}")

        # Mark attendance and save to Firestore
        for match in matches:
            try:
                student_id = match["student_id"]
                today = datetime.now().date().isoformat()
                
                # Check if already marked today
                app_ref = get_db().collection(FIRESTORE_ROOT).document(user_id)
                existing = app_ref.collection("attendance").where("student_id", "==", student_id).stream()
                
                already_marked = False
                for att_doc in existing:
                    att_timestamp = att_doc.to_dict().get("timestamp", "")
                    if att_timestamp.startswith(today):
                        already_marked = True
                        break
                
                if not already_marked:
                    # Save to Firestore
                    attendance_data = {
                        "student_id": student_id,
                        "confidence": match["confidence"],
                        "timestamp": datetime.now().isoformat(),
                        "camera_id": device_id
                    }
                    app_ref.collection("attendance").document(str(uuid.uuid4())).set(attendance_data)
                    print(f"✅ Attendance saved for {student_id}")
            except Exception as e:
                print(f"Error saving attendance: {e}")

        return jsonify({"matches": matches})
        
    except Exception as e:
        print(f"❌ Process frame error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e), "matches": []}), 500


# =========================
# FIREBASE CLOUD FUNCTION EXPORT (ONLY ONE)
# =========================

@https_fn.on_request(
    memory=options.MemoryOption.GB_4,
    timeout_sec=540,
    max_instances=10,
    min_instances=0
)
def visage_api(req: https_fn.Request) -> https_fn.Response:
    """
    Single Firebase Cloud Function that wraps all Flask routes
    All APIs accessible under: /visage_api/*
    """
    try:
        # Handle OPTIONS preflight requests
        if req.method == 'OPTIONS':
            return https_fn.Response(
                response='',
                status=204,
                headers={
                    'Access-Control-Allow-Origin': req.headers.get('Origin', '*'),
                    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type, X-User-Id, Accept',
                    'Access-Control-Allow-Credentials': 'true',
                    'Access-Control-Max-Age': '3600',
                }
            )
        
        # Process request through Flask
        with app.test_request_context(
            path=req.path,
            method=req.method,
            data=req.get_data(),
            headers=dict(req.headers),
            query_string=req.query_string,
            environ_base=req.environ
        ):
            flask_response = app.full_dispatch_request()
        
        # Get response data
        response_body = flask_response.get_data(as_text=True)
        
        # Build headers dict with CORS headers
        headers_dict = dict(flask_response.headers)
        origin = req.headers.get('Origin', '*')
        headers_dict['Access-Control-Allow-Origin'] = origin
        headers_dict['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS'
        headers_dict['Access-Control-Allow-Headers'] = 'Content-Type, X-User-Id, Accept'
        headers_dict['Access-Control-Allow-Credentials'] = 'true'
        
        # Return Firebase response
        return https_fn.Response(
            response=response_body,
            status=flask_response.status_code,
            headers=headers_dict,
            mimetype=flask_response.mimetype or 'application/json'
        )
    except Exception as e:
        print(f"❌ Cloud Function Error: {e}")
        import traceback
        traceback.print_exc()
        return https_fn.Response(
            response=json.dumps({"error": "Internal Server Error", "details": str(e)}),
            status=500,
            headers={
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type, X-User-Id, Accept',
                'Content-Type': 'application/json'
            }
        )


# =========================
# SEPARATE 1ST GEN CLOUD FUNCTION FOR PROCESS-FRAME
# Handles ML workloads better with more memory/timeout
# =========================
from firebase_functions import https_fn as https_fn_v1

@https_fn_v1.on_request(
    memory=options.MemoryOption.GB_4,
    timeout_sec=540,
    max_instances=5
)
def process_frame_v2(req: https_fn_v1.Request) -> https_fn_v1.Response:
    """
    Dedicated 1st gen function for process-frame with higher memory
    """
    # CORS handling
    if req.method == 'OPTIONS':
        return https_fn_v1.Response(
            response='',
            status=204,
            headers={
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'POST, OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type, X-User-Id, Accept',
                'Access-Control-Max-Age': '3600',
            }
        )
    
    headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-User-Id, Accept',
        'Content-Type': 'application/json'
    }
    
    try:
        # Forward to Flask app's process-frame endpoint
        with app.test_request_context(
            path='/process-frame',
            method=req.method,
            data=req.get_data(),
            headers=dict(req.headers),
            query_string=req.query_string
        ):
            flask_response = app.full_dispatch_request()
        
        response_body = flask_response.get_data(as_text=True)
        response_headers = dict(flask_response.headers)
        response_headers.update(headers)
        
        return https_fn_v1.Response(
            response=response_body,
            status=flask_response.status_code,
            headers=response_headers
        )
    except Exception as e:
        print(f"❌ process_frame_v2 error: {e}")
        import traceback
        traceback.print_exc()
        return https_fn_v1.Response(
            response=json.dumps({"error": str(e)}),
            status=500,
            headers=headers
        )
