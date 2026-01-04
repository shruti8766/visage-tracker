# api/sockets.py
from fastapi import WebSocket, WebSocketDisconnect
from typing import List
import json
import asyncio
import cv2
import numpy as np
import base64
from datetime import datetime
import sys
import os
import insightface
import sqlite3
from collections import defaultdict

# Add parent directory to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database import Database
from registration import ContinuousRegistration

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self.db = Database()
        self.face_model = None
        self.embeddings_db = {}
        self.marked_today = set()
        self.confidence_threshold = 0.55
        
    def load_face_model(self):
        """Load the face recognition model"""
        if self.face_model is None:
            print("Loading face model for WebSocket...")
            self.face_model = insightface.app.FaceAnalysis(
                name='buffalo_l',
                providers=['CPUExecutionProvider']
            )
            self.face_model.prepare(ctx_id=-1, det_size=(640, 640))
            print("✓ Face model loaded")
    
    def load_embeddings_db(self):
        """Load all student embeddings"""
        conn = sqlite3.connect(self.db.db_path)
        cursor = conn.cursor()
        cursor.execute('SELECT student_id, embedding FROM face_embeddings')
        rows = cursor.fetchall()
        conn.close()
        
        embeddings_dict = defaultdict(list)
        
        for student_id, embedding_json in rows:
            try:
                data = json.loads(embedding_json)
                if isinstance(data, dict) and 'embedding' in data:
                    embedding = np.array(data['embedding'])
                    pose_info = data.get('pose_category', 'unknown')
                else:
                    embedding = np.array(data)
                    pose_info = 'legacy'
                
                embeddings_dict[student_id].append({
                    'embedding': embedding,
                    'pose': pose_info
                })
            except:
                embedding = np.array(json.loads(embedding_json))
                embeddings_dict[student_id].append({
                    'embedding': embedding,
                    'pose': 'legacy'
                })
        
        self.embeddings_db = embeddings_dict
        print(f"✓ Loaded {len(embeddings_dict)} students with embeddings")
    
    def get_todays_marked_students(self):
        """Get students marked today"""
        conn = sqlite3.connect(self.db.db_path)
        cursor = conn.cursor()
        cursor.execute('''
            SELECT DISTINCT student_id FROM attendance 
            WHERE DATE(timestamp) = DATE('now')
        ''')
        marked = {row[0] for row in cursor.fetchall()}
        conn.close()
        return marked
    
    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
    
    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
    
    async def broadcast(self, message: dict):
        """Broadcast message to all connected clients"""
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except:
                disconnected.append(connection)
        
        for connection in disconnected:
            self.disconnect(connection)
    
    async def send_personal_message(self, message: dict, websocket: WebSocket):
        """Send message to specific client"""
        await websocket.send_json(message)

manager = ConnectionManager()

async def handle_attendance_stream(websocket: WebSocket, conn_manager: ConnectionManager):
    """Handle WebSocket connection for attendance streaming"""
    await conn_manager.connect(websocket)
    
    # Load model and embeddings if not already loaded
    if conn_manager.face_model is None:
        conn_manager.load_face_model()
    
    if not conn_manager.embeddings_db:
        conn_manager.load_embeddings_db()
    
    conn_manager.marked_today = conn_manager.get_todays_marked_students()
    
    print(f"✓ WebSocket connected. Students: {len(conn_manager.embeddings_db)}, Marked today: {len(conn_manager.marked_today)}")
    
    try:
        while True:
            # Receive frame data from client
            data = await websocket.receive_text()
            message = json.loads(data)
            
            if message.get("type") == "frame":
                # Process frame for face recognition
                await process_frame(message.get("data"), websocket, conn_manager)
            
            elif message.get("type") == "status":
                # Send current status
                await send_status_update(websocket, conn_manager)
            
            elif message.get("type") == "refresh":
                # Refresh marked list
                conn_manager.marked_today = conn_manager.get_todays_marked_students()
                conn_manager.load_embeddings_db()
                await send_status_update(websocket, conn_manager)
    
    except WebSocketDisconnect:
        conn_manager.disconnect(websocket)
        print("✗ WebSocket disconnected")

async def process_frame(frame_data: str, websocket: WebSocket, conn_manager: ConnectionManager):
    """Process frame for face recognition"""
    try:
        # Decode base64 image
        if "," in frame_data:
            img_bytes = base64.b64decode(frame_data.split(",")[1])
        else:
            img_bytes = base64.b64decode(frame_data)
        
        nparr = np.frombuffer(img_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            return
        
        # Detect faces using the face model
        faces = conn_manager.face_model.get(img)
        
        recognitions = []
        
        for face in faces:
            bbox = face.bbox.astype(int).tolist()
            embedding = face.embedding
            
            # Recognize face
            student_id, confidence, pose_type = recognize_face_enhanced(
                embedding, conn_manager
            )
            
            if student_id and confidence > conn_manager.confidence_threshold:
                # Get student name
                conn = sqlite3.connect(conn_manager.db.db_path)
                cursor = conn.cursor()
                cursor.execute(
                    "SELECT name FROM students WHERE id = ?",
                    (student_id,)
                )
                result = cursor.fetchone()
                conn.close()
                
                student_name = result[0] if result else student_id
                
                # Check if already marked today
                is_marked = student_id in conn_manager.marked_today
                
                # Mark attendance if not already marked
                if not is_marked:
                    mark_attendance(student_id, confidence, conn_manager)
                    is_marked = True
                
                recognitions.append({
                    "student_id": student_id,
                    "student_name": student_name,
                    "confidence": float(confidence),
                    "pose_type": pose_type,
                    "bbox": bbox,
                    "is_marked": is_marked,
                    "is_new_mark": not is_marked
                })
            else:
                recognitions.append({
                    "student_id": None,
                    "confidence": float(confidence) if confidence else 0,
                    "bbox": bbox,
                    "is_marked": False,
                    "is_new_mark": False
                })
        
        response = {
            "type": "recognition_result",
            "timestamp": datetime.now().isoformat(),
            "faces_detected": len(faces),
            "recognitions": recognitions
        }
        
        await conn_manager.send_personal_message(response, websocket)
    
    except Exception as e:
        print(f"Error processing frame: {e}")
        import traceback
        traceback.print_exc()

def recognize_face_enhanced(embedding, conn_manager):
    """Recognize face using embeddings database"""
    best_student = None
    best_confidence = 0
    best_pose = ""
    
    for student_id, emb_list in conn_manager.embeddings_db.items():
        for emb_data in emb_list:
            confidence = cosine_similarity(embedding, emb_data['embedding'])
            if confidence > best_confidence:
                best_confidence = confidence
                best_student = student_id
                best_pose = emb_data['pose']
    
    if best_student and len(conn_manager.embeddings_db[best_student]) >= 10:
        threshold = conn_manager.confidence_threshold - 0.05
    else:
        threshold = conn_manager.confidence_threshold
    
    if best_confidence > threshold:
        return best_student, best_confidence, best_pose
    
    return None, best_confidence, ""

def cosine_similarity(a, b):
    """Calculate cosine similarity between two vectors"""
    return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))

def mark_attendance(student_id, confidence, conn_manager):
    """Mark attendance for a student"""
    try:
        conn_manager.db.mark_attendance(student_id, confidence)
        conn_manager.marked_today.add(student_id)
        print(f"✓ Attendance marked: {student_id} (confidence: {confidence:.2%})")
    except Exception as e:
        print(f"Error marking attendance: {e}")

async def send_status_update(websocket: WebSocket, conn_manager: ConnectionManager):
    """Send system status update"""
    # Get today's attendance
    conn = sqlite3.connect(conn_manager.db.db_path)
    cursor = conn.cursor()
    
    cursor.execute('''
        SELECT COUNT(DISTINCT student_id) 
        FROM attendance 
        WHERE DATE(timestamp) = DATE('now')
    ''')
    today_marked = cursor.fetchone()[0]
    
    cursor.execute("SELECT COUNT(*) FROM students")
    total_students = cursor.fetchone()[0]
    
    # Get recent attendance
    cursor.execute('''
        SELECT s.name, s.id, a.timestamp, a.confidence
        FROM attendance a
        JOIN students s ON a.student_id = s.id
        WHERE DATE(a.timestamp) = DATE('now')
        ORDER BY a.timestamp DESC
        LIMIT 10
    ''')
    recent_attendance = cursor.fetchall()
    
    conn.close()
    
    status = {
        "type": "status_update",
        "timestamp": datetime.now().isoformat(),
        "marked_today": today_marked,
        "total_students": total_students,
        "attendance_rate": (today_marked / total_students * 100) if total_students > 0 else 0,
        "recent_attendance": [
            {
                "name": r[0],
                "student_id": r[1],
                "timestamp": r[2],
                "confidence": r[3]
            }
            for r in recent_attendance
        ]
    }
    
    await conn_manager.send_personal_message(status, websocket)

async def handle_registration_stream(websocket: WebSocket, conn_manager: ConnectionManager):
    """Handle WebSocket for registration process"""
    await conn_manager.connect(websocket)
    
    # Load model if not already loaded
    if conn_manager.face_model is None:
        conn_manager.load_face_model()
    
    try:
        registration_data = {
            "student_id": None,
            "name": None,
            "captured_poses": {},
            "embeddings_count": 0,
            "start_time": datetime.now(),
            "duration": 30
        }
        
        while True:
            data = await websocket.receive_text()
            message = json.loads(data)
            
            if message.get("type") == "start_registration":
                registration_data["student_id"] = message.get("student_id")
                registration_data["name"] = message.get("name")
                registration_data["duration"] = message.get("duration", 30)
                registration_data["start_time"] = datetime.now()
                
                # Add student to database
                conn_manager.db.add_student(
                    registration_data["student_id"],
                    registration_data["name"]
                )
                
                await conn_manager.send_personal_message({
                    "type": "registration_started",
                    "message": f"Starting registration for {registration_data['name']}",
                    "duration": registration_data["duration"]
                }, websocket)
            
            elif message.get("type") == "registration_frame":
                # Process frame for registration
                await process_registration_frame(
                    message.get("data"), 
                    registration_data,
                    websocket,
                    conn_manager
                )
            
            elif message.get("type") == "complete_registration":
                # Complete registration
                await complete_registration(registration_data, websocket, conn_manager)
                break
    
    except WebSocketDisconnect:
        conn_manager.disconnect(websocket)
        print("✗ Registration WebSocket disconnected")

async def process_registration_frame(frame_data: str, registration_data: dict, websocket: WebSocket, conn_manager: ConnectionManager):
    """Process frame during registration"""
    try:
        # Decode base64 image
        if "," in frame_data:
            img_bytes = base64.b64decode(frame_data.split(",")[1])
        else:
            img_bytes = base64.b64decode(frame_data)
        
        nparr = np.frombuffer(img_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            return
        
        # Detect faces
        faces = conn_manager.face_model.get(img)
        
        if len(faces) > 0:
            face = faces[0]
            bbox = face.bbox.astype(int).tolist()
            embedding = face.embedding
            
            # Estimate pose category (simplified)
            pose_category = estimate_pose_category(face)
            
            # Save embedding
            if pose_category not in registration_data["captured_poses"]:
                registration_data["captured_poses"][pose_category] = []
            
            # Add embedding
            pose_list = registration_data["captured_poses"][pose_category]
            if len(pose_list) < 8:  # Max 8 per pose for better accuracy
                pose_list.append(embedding)
                
                # Save to database
                enhanced_data = {
                    'embedding': embedding.tolist(),
                    'pose_category': pose_category,
                    'capture_type': 'websocket',
                    'timestamp': datetime.now().isoformat()
                }
                
                conn_manager.db.add_embedding(
                    registration_data["student_id"],
                    enhanced_data,
                    f"{pose_category}_{len(pose_list)}"
                )
                
                registration_data["embeddings_count"] += 1
            
            # Send progress
            elapsed = (datetime.now() - registration_data["start_time"]).total_seconds()
            remaining = max(0, registration_data["duration"] - elapsed)
            
            progress = {
                "type": "registration_progress",
                "faces_detected": 1,
                "pose_category": pose_category,
                "poses_captured": len(registration_data["captured_poses"]),
                "total_embeddings": registration_data["embeddings_count"],
                "bbox": bbox,
                "time_remaining": remaining,
                "captured_poses": list(registration_data["captured_poses"].keys())
            }
            
            await conn_manager.send_personal_message(progress, websocket)
        else:
            # No face detected
            await conn_manager.send_personal_message({
                "type": "registration_progress",
                "faces_detected": 0,
                "time_remaining": max(0, registration_data["duration"] - 
                                    (datetime.now() - registration_data["start_time"]).total_seconds())
            }, websocket)
    
    except Exception as e:
        print(f"Error processing registration frame: {e}")
        import traceback
        traceback.print_exc()

def estimate_pose_category(face):
    """Estimate pose category from face landmarks"""
    if not hasattr(face, 'kps') or face.kps is None:
        return "frontal"
    
    landmarks = face.kps
    left_eye = landmarks[0]
    right_eye = landmarks[1]
    nose = landmarks[2]
    
    eye_distance = abs(right_eye[0] - left_eye[0])
    
    if eye_distance < 30:
        if left_eye[0] < right_eye[0]:
            return "left_profile"
        else:
            return "right_profile"
    else:
        center_x = (left_eye[0] + right_eye[0]) / 2
        yaw = (nose[0] - center_x) / 10
        
        if abs(yaw) < 15:
            return "frontal"
        elif 15 <= abs(yaw) < 45:
            return "slight_left" if yaw < 0 else "slight_right"
        else:
            return "left_profile" if yaw < 0 else "right_profile"

async def complete_registration(registration_data: dict, websocket: WebSocket, conn_manager: ConnectionManager):
    """Complete the registration process"""
    try:
        # Reload embeddings database
        conn_manager.load_embeddings_db()
        
        await conn_manager.send_personal_message({
            "type": "registration_complete",
            "message": f"Registration complete for {registration_data['name']}",
            "student_id": registration_data["student_id"],
            "embeddings_saved": registration_data["embeddings_count"],
            "poses_captured": len(registration_data["captured_poses"])
        }, websocket)
    
    except Exception as e:
        print(f"Error completing registration: {e}")
        await conn_manager.send_personal_message({
            "type": "registration_error",
            "error": str(e)
        }, websocket)