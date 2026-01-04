"""
Separate 1st Gen Cloud Function for process-frame endpoint
Handles heavy ML libraries (opencv, insightface) better than 2nd gen
"""

import os
import json
import base64
import uuid
from datetime import datetime
from collections import defaultdict
import numpy as np
import cv2
import insightface
from firebase_admin import initialize_app, firestore
from flask import Request

# Initialize Firebase
try:
    initialize_app()
except ValueError:
    pass

_db = None

def get_db():
    global _db
    if _db is None:
        _db = firestore.client()
    return _db

FIRESTORE_ROOT = "attendance_apps"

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

def cosine(a, b):
    """Calculate cosine similarity"""
    return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))

class FaceEngine:
    def __init__(self, user_id: str):
        self.user_id = user_id
        self.model = None
        self.embeddings = defaultdict(list)
        self.loaded = False

    def load_model(self):
        if not self.model:
            print("🔄 Loading face recognition model...")
            self.model = insightface.app.FaceAnalysis(
                name="buffalo_l",
                providers=["CPUExecutionProvider"]
            )
            self.model.prepare(ctx_id=-1, det_size=(640, 640))
            print("✅ Face recognition model loaded")

    def load_embeddings(self):
        """Load embeddings from Firestore for the current user"""
        if self.loaded:
            return
        
        try:
            print(f"🔄 Loading embeddings for user {self.user_id}...")
            embeddings_ref = get_db().collection(FIRESTORE_ROOT).document(self.user_id).collection("face_embeddings")
            docs = embeddings_ref.stream()
            
            self.embeddings.clear()
            for doc in docs:
                data = doc.to_dict()
                student_id = data.get("student_id")
                embedding_list = data.get("embedding", [])
                if student_id and embedding_list:
                    self.embeddings[student_id].append(np.array(embedding_list))
            
            self.loaded = True
            print(f"✅ Loaded {sum(len(v) for v in self.embeddings.values())} embeddings for {len(self.embeddings)} students")
        except Exception as e:
            print(f"❌ Error loading embeddings: {e}")
            self.loaded = True

def process_frame(request: Request):
    """
    1st Gen Cloud Function for processing frames
    This has better memory/timeout support for ML libraries
    """
    # Set CORS headers
    if request.method == 'OPTIONS':
        headers = {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, X-User-Id, Accept',
            'Access-Control-Max-Age': '3600',
        }
        return ('', 204, headers)

    headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-User-Id, Accept',
        'Content-Type': 'application/json'
    }

    try:
        # Get user ID from header
        user_id = request.headers.get("X-User-Id")
        if not user_id or user_id == "null" or user_id == "undefined":
            return (json.dumps({"error": "Invalid or missing X-User-Id"}), 401, headers)

        # Get request payload
        request_json = request.get_json(silent=True)
        if not request_json:
            return (json.dumps({"matches": []}), 200, headers)

        frame_data = request_json.get("frame")
        device_id = request_json.get("device_id", "PRIMARY_NODE_01")
        
        print(f"🔍 Processing frame for user: {user_id}, device: {device_id}")
        
        if not frame_data:
            return (json.dumps({"matches": []}), 200, headers)

        # Decode frame
        if isinstance(frame_data, str) and ',' in frame_data:
            frame_data = frame_data.split(',')[1]
        
        try:
            img_bytes = base64.b64decode(frame_data)
            nparr = np.frombuffer(img_bytes, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        except Exception as e:
            print(f"❌ Frame decode error: {e}")
            return (json.dumps({"matches": []}), 200, headers)

        if img is None:
            print("❌ Failed to decode image")
            return (json.dumps({"matches": []}), 200, headers)

        # Preprocess image
        img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        img = preprocess_image(img)
        
        if img is None:
            print("❌ Image preprocessing failed")
            return (json.dumps({"matches": []}), 200, headers)

        # Load face engine
        try:
            engine = FaceEngine(user_id)
            engine.load_model()
            engine.load_embeddings()
        except Exception as e:
            print(f"❌ Face engine error: {e}")
            import traceback
            traceback.print_exc()
            return (json.dumps({"error": "Face recognition service unavailable", "details": str(e)}), 503, headers)

        # Detect and match faces
        faces = engine.model.get(img)
        matches = []
        
        print(f"🔍 Found {len(faces)} faces in frame")

        for face in faces:
            best_id, best_conf = None, 0
            
            # Compare against stored embeddings
            for student_id, embeddings_list in engine.embeddings.items():
                for emb in embeddings_list:
                    try:
                        # Calculate cosine similarity
                        sim = 1 - cosine(face.embedding, emb)
                        
                        if sim > best_conf:
                            best_id, best_conf = student_id, sim
                    except Exception as e:
                        print(f"Error comparing embeddings: {e}")
                        continue

            # Apply threshold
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

        return (json.dumps({"matches": matches}), 200, headers)
        
    except Exception as e:
        print(f"❌ Process frame error: {e}")
        import traceback
        traceback.print_exc()
        return (json.dumps({"error": str(e), "matches": []}), 500, headers)
