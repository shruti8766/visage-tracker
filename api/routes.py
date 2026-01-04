# api/routes.py
from fastapi import APIRouter, HTTPException, UploadFile, File, Form, BackgroundTasks, Query
from fastapi.responses import StreamingResponse
import cv2
import numpy as np
import sqlite3
from datetime import datetime, timedelta
from typing import List, Optional
import sys
import os

# Add parent directory to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database import Database

router = APIRouter(prefix="/api/v1", tags=["attendance"])

# Initialize database
db = Database()

@router.get("/")
async def api_root():
    """API root endpoint"""
    return {
        "message": "Face Attendance System API",
        "version": "1.0.0",
        "endpoints": [
            "/api/v1/students",
            "/api/v1/attendance",
            "/api/v1/register",
            "/api/v1/stats",
            "/api/v1/capture"
        ]
    }

@router.get("/students")
async def get_students(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    search: Optional[str] = None
):
    """Get list of registered students"""
    conn = sqlite3.connect(db.db_path)
    cursor = conn.cursor()
    
    query = "SELECT id, name, registration_date FROM students"
    params = []
    
    if search:
        query += " WHERE name LIKE ? OR id LIKE ?"
        search_term = f"%{search}%"
        params.extend([search_term, search_term])
    
    query += " ORDER BY registration_date DESC LIMIT ? OFFSET ?"
    params.extend([limit, (page - 1) * limit])
    
    cursor.execute(query, params)
    students = cursor.fetchall()
    
    # Get total count
    count_query = "SELECT COUNT(*) FROM students"
    if search:
        count_query += " WHERE name LIKE ? OR id LIKE ?"
    
    cursor.execute(count_query, params[:-2] if search else [])
    total = cursor.fetchone()[0]
    
    conn.close()
    
    return {
        "students": [
            {
                "id": s[0],
                "name": s[1],
                "registration_date": s[2],
                "embeddings_count": len(db.get_student_embeddings(s[0]))
            }
            for s in students
        ],
        "page": page,
        "limit": limit,
        "total": total,
        "pages": (total + limit - 1) // limit
    }

@router.get("/students/{student_id}")
async def get_student_details(student_id: str):
    """Get detailed information about a specific student"""
    conn = sqlite3.connect(db.db_path)
    cursor = conn.cursor()
    
    # Get student info
    cursor.execute(
        "SELECT id, name, registration_date FROM students WHERE id = ?",
        (student_id,)
    )
    student = cursor.fetchone()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    # Get attendance records
    cursor.execute('''
        SELECT timestamp, confidence 
        FROM attendance 
        WHERE student_id = ? 
        ORDER BY timestamp DESC 
        LIMIT 10
    ''', (student_id,))
    
    attendance_records = cursor.fetchall()
    
    # Get embeddings count
    embeddings = db.get_student_embeddings(student_id)
    
    conn.close()
    
    return {
        "student": {
            "id": student[0],
            "name": student[1],
            "registration_date": student[2]
        },
        "embeddings_count": len(embeddings),
        "recent_attendance": [
            {
                "timestamp": record[0],
                "confidence": record[1]
            }
            for record in attendance_records
        ]
    }
@router.delete("/students/{student_id}")
async def delete_student(student_id: str):
    """Delete a student and all associated data"""
    conn = sqlite3.connect(db.db_path)
    cursor = conn.cursor()
    
    try:
        # Delete in correct order (due to foreign keys)
        cursor.execute("DELETE FROM attendance WHERE student_id = ?", (student_id,))
        cursor.execute("DELETE FROM face_embeddings WHERE student_id = ?", (student_id,))
        cursor.execute("DELETE FROM students WHERE id = ?", (student_id,))
        
        conn.commit()
        deleted = cursor.rowcount > 0
        
        conn.close()
        
        if not deleted:
            raise HTTPException(status_code=404, detail="Student not found")
        
        return {"message": f"Student {student_id} deleted successfully"}
    
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/attendance")
async def get_attendance(
    date: Optional[str] = None,
    student_id: Optional[str] = None,
    page: int = 1,
    limit: int = 50
):
    """Get attendance records"""
    conn = sqlite3.connect(db.db_path)
    cursor = conn.cursor()
    
    query = '''
        SELECT a.id, s.name, s.id as student_id, a.timestamp, a.confidence
        FROM attendance a
        JOIN students s ON a.student_id = s.id
    '''
    params = []
    conditions = []
    
    if date:
        conditions.append("DATE(a.timestamp) = DATE(?)")
        params.append(date)
    
    if student_id:
        conditions.append("a.student_id = ?")
        params.append(student_id)
    
    if conditions:
        query += " WHERE " + " AND ".join(conditions)
    
    query += " ORDER BY a.timestamp DESC LIMIT ? OFFSET ?"
    params.extend([limit, (page - 1) * limit])
    
    cursor.execute(query, params)
    records = cursor.fetchall()
    
    # Get total count
    count_query = "SELECT COUNT(*) FROM attendance a"
    if conditions:
        count_query += " WHERE " + " AND ".join(conditions)
    
    cursor.execute(count_query, params[:-2] if conditions else [])
    total = cursor.fetchone()[0]
    
    conn.close()
    
    return {
        "attendance": [
            {
                "id": r[0],
                "student_name": r[1],
                "student_id": r[2],
                "timestamp": r[3],
                "confidence": r[4]
            }
            for r in records
        ],
        "page": page,
        "limit": limit,
        "total": total,
        "pages": (total + limit - 1) // limit
    }

@router.get("/attendance/today")
async def get_today_attendance():
    """Get today's attendance summary"""
    conn = sqlite3.connect(db.db_path)
    cursor = conn.cursor()
    
    # Get today's date
    today = datetime.now().strftime("%Y-%m-%d")
    
    # Get marked students today
    cursor.execute('''
        SELECT DISTINCT a.student_id, s.name, MAX(a.timestamp) as last_seen
        FROM attendance a
        JOIN students s ON a.student_id = s.id
        WHERE DATE(a.timestamp) = DATE(?)
        GROUP BY a.student_id
        ORDER BY last_seen DESC
    ''', (today,))
    
    marked_students = cursor.fetchall()
    
    # Get total students count
    cursor.execute("SELECT COUNT(*) FROM students")
    total_students = cursor.fetchone()[0]
    
    conn.close()
    
    return {
        "date": today,
        "marked_count": len(marked_students),
        "total_students": total_students,
        "attendance_rate": (len(marked_students) / total_students * 100) if total_students > 0 else 0,
        "marked_students": [
            {
                "student_id": s[0],
                "name": s[1],
                "last_seen": s[2]
            }
            for s in marked_students
        ]
    }

@router.get("/attendance/by-date")
async def get_attendance_by_date(
    date: Optional[str] = None
):
    """Get attendance for a specific date or all dates"""
    conn = sqlite3.connect(db.db_path)
    cursor = conn.cursor()
    
    if date:
        # Get attendance for specific date
        cursor.execute('''
            SELECT s.name, s.id, a.timestamp, a.confidence
            FROM attendance a
            JOIN students s ON a.student_id = s.id
            WHERE DATE(a.timestamp) = DATE(?)
            ORDER BY a.timestamp DESC
        ''', (date,))
        
        records = cursor.fetchall()
        
        return {
            "date": date,
            "count": len(records),
            "attendance": [
                {
                    "name": r[0],
                    "student_id": r[1],
                    "timestamp": r[2],
                    "confidence": r[3]
                }
                for r in records
            ]
        }
    else:
        # Get all dates with attendance count
        cursor.execute('''
            SELECT DATE(timestamp) as date, 
                   COUNT(DISTINCT student_id) as count,
                   GROUP_CONCAT(DISTINCT s.name) as students
            FROM attendance a
            JOIN students s ON a.student_id = s.id
            GROUP BY DATE(timestamp)
            ORDER BY date DESC
        ''')
        
        dates = cursor.fetchall()
        
        conn.close()
        
        return {
            "dates": [
                {
                    "date": d[0],
                    "count": d[1],
                    "students": d[2].split(',') if d[2] else []
                }
                for d in dates
            ]
        }

@router.get("/attendance/stats")
async def get_attendance_stats(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
):
    """Get attendance statistics"""
    conn = sqlite3.connect(db.db_path)
    cursor = conn.cursor()
    
    if not start_date:
        start_date = (datetime.now() - timedelta(days=30)).strftime("%Y-%m-%d")
    if not end_date:
        end_date = datetime.now().strftime("%Y-%m-%d")
    
    # Get daily attendance
    cursor.execute('''
        SELECT DATE(timestamp) as date, 
               COUNT(DISTINCT student_id) as present_count
        FROM attendance
        WHERE DATE(timestamp) BETWEEN DATE(?) AND DATE(?)
        GROUP BY DATE(timestamp)
        ORDER BY date
    ''', (start_date, end_date))
    
    daily_data = cursor.fetchall()
    
    # Get total students
    cursor.execute("SELECT COUNT(*) FROM students")
    total_students = cursor.fetchone()[0]
    
    conn.close()
    
    return {
        "start_date": start_date,
        "end_date": end_date,
        "total_students": total_students,
        "daily_attendance": [
            {
                "date": d[0],
                "present": d[1],
                "percentage": (d[1] / total_students * 100) if total_students > 0 else 0
            }
            for d in daily_data
        ]
    }

@router.post("/register")
async def register_student(
    student_id: str = Form(..., description="Student ID"),
    name: str = Form(..., description="Full name"),
    duration: int = Form(30, ge=10, le=120, description="Capture duration in seconds"),
    images: List[UploadFile] = File(None)
):
    """Register a new student"""
    
    if images:
        # Manual registration with uploaded images
        return await register_with_images(student_id, name, images)
    else:
        # Automatic registration with webcam
        background_tasks.add_task(
            start_continuous_registration,
            student_id, name, duration
        )
        return {
            "message": f"Registration started for {name}",
            "student_id": student_id,
            "duration": duration,
            "status": "processing"
        }

async def register_with_images(student_id: str, name: str, images: List[UploadFile]):
    """Register student with uploaded images"""
    try:
        # Add student to database
        db.add_student(student_id, name)
        
        embeddings_added = 0
        
        for image in images:
            # Read and process image
            contents = await image.read()
            nparr = np.frombuffer(contents, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if img is not None:
                # Detect face
                faces = face_model.get(img)
                
                if len(faces) > 0:
                    face = faces[0]
                    embedding = face.embedding
                    
                    # Save embedding
                    db.add_embedding(student_id, embedding, "uploaded")
                    embeddings_added += 1
        
        return {
            "message": f"Student {name} registered successfully",
            "student_id": student_id,
            "embeddings_added": embeddings_added,
            "status": "completed"
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

def start_continuous_registration(student_id: str, name: str, duration: int):
    """Start continuous registration in background"""
    try:
        from registration import ContinuousRegistration
        reg = ContinuousRegistration()
        reg.capture_continuous(student_id, name, duration)
    except Exception as e:
        print(f"Registration failed: {e}")

@router.post("/capture")
async def capture_and_recognize(image: UploadFile = File(...)):
    """Capture and recognize face from image"""
    try:
        contents = await image.read()
        nparr = np.frombuffer(contents, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            raise HTTPException(status_code=400, detail="Invalid image")
        
        # For now, return a placeholder response
        # WebSocket will handle real-time face recognition
        return {
            "message": "Image received. Use WebSocket for real-time recognition.",
            "faces_detected": 0,
            "recognitions": [],
            "timestamp": datetime.now().isoformat()
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/stats")
async def get_system_stats():
    """Get system statistics"""
    conn = sqlite3.connect(db.db_path)
    cursor = conn.cursor()
    
    # Get counts
    cursor.execute("SELECT COUNT(*) FROM students")
    total_students = cursor.fetchone()[0]
    
    cursor.execute("SELECT COUNT(*) FROM face_embeddings")
    total_embeddings = cursor.fetchone()[0]
    
    cursor.execute("SELECT COUNT(*) FROM attendance")
    total_attendance_records = cursor.fetchone()[0]
    
    # Today's stats
    today = datetime.now().strftime("%Y-%m-%d")
    cursor.execute('''
        SELECT COUNT(DISTINCT student_id) 
        FROM attendance 
        WHERE DATE(timestamp) = DATE(?)
    ''', (today,))
    today_marked = cursor.fetchone()[0]
    
    # Recent activity
    cursor.execute('''
        SELECT DATE(timestamp) as date, COUNT(*) as count
        FROM attendance
        GROUP BY DATE(timestamp)
        ORDER BY date DESC
        LIMIT 7
    ''')
    weekly_activity = cursor.fetchall()
    
    conn.close()
    
    return {
        "total_students": total_students,
        "total_embeddings": total_embeddings,
        "total_attendance_records": total_attendance_records,
        "today_marked": today_marked,
        "today_attendance_rate": (today_marked / total_students * 100) if total_students > 0 else 0,
        "weekly_activity": [
            {"date": w[0], "count": w[1]}
            for w in weekly_activity
        ],
        "uptime": "running"  # Could be enhanced with actual uptime tracking
    }

@router.get("/export/attendance")
async def export_attendance(
    format: str = "csv",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
):
    """Export attendance data"""
    conn = sqlite3.connect(db.db_path)
    cursor = conn.cursor()
    
    query = '''
        SELECT s.name, s.id, a.timestamp, a.confidence
        FROM attendance a
        JOIN students s ON a.student_id = s.id
    '''
    params = []
    
    if start_date and end_date:
        query += " WHERE DATE(a.timestamp) BETWEEN DATE(?) AND DATE(?)"
        params.extend([start_date, end_date])
    
    query += " ORDER BY a.timestamp"
    
    cursor.execute(query, params)
    records = cursor.fetchall()
    
    conn.close()
    
    if format.lower() == "csv":
        csv_content = "Name,Student ID,Timestamp,Confidence\n"
        for record in records:
            csv_content += f'{record[0]},{record[1]},{record[2]},{record[3]}\n'
        
        return StreamingResponse(
            iter([csv_content]),
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename=attendance_{datetime.now().strftime('%Y%m%d')}.csv"}
        )
    
    elif format.lower() == "json":
        return {
            "records": [
                {
                    "name": r[0],
                    "student_id": r[1],
                    "timestamp": r[2],
                    "confidence": r[3]
                }
                for r in records
            ],
            "export_date": datetime.now().isoformat(),
            "count": len(records)
        }
    
    else:
        raise HTTPException(status_code=400, detail="Invalid format. Use 'csv' or 'json'")