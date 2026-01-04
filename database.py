# database.py
import sqlite3
import json
import numpy as np


class Database:
    def __init__(self, db_path='attendance.db'):
        self.db_path = db_path
        self.init_db()
    
    def init_db(self):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        
        # Students table
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS students (
            id TEXT PRIMARY KEY,
            name TEXT,
            registration_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        ''')
        
        # Face embeddings table
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS face_embeddings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT,
            embedding BLOB,
            pose_type TEXT,
            FOREIGN KEY (student_id) REFERENCES students (id)
        )
        ''')
        
        # Attendance table
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            confidence REAL,
            FOREIGN KEY (student_id) REFERENCES students (id)
        )
        ''')
        
        conn.commit()
        conn.close()
    
    def add_student(self, student_id, name):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            'INSERT OR IGNORE INTO students (id, name) VALUES (?, ?)',
            (student_id, name)
        )
        conn.commit()
        conn.close()
    
    def add_embedding(self, student_id, embedding, pose_type):
        """Store embedding as JSON string"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        embedding_json = json.dumps(embedding.tolist() if isinstance(embedding, np.ndarray) else embedding)
        cursor.execute(
            'INSERT INTO face_embeddings (student_id, embedding, pose_type) VALUES (?, ?, ?)',
            (student_id, embedding_json, pose_type)
        )
        conn.commit()
        conn.close()
    
    def get_student_embeddings(self, student_id):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            'SELECT embedding, pose_type FROM face_embeddings WHERE student_id = ?',
            (student_id,)
        )
        rows = cursor.fetchall()
        conn.close()
        
        embeddings = []
        for embedding_json, pose_type in rows:
            embedding = json.loads(embedding_json)
            embeddings.append({
                'embedding': np.array(embedding),
                'pose_type': pose_type
            })
        return embeddings
    
    def get_all_embeddings(self):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute('SELECT student_id, embedding FROM face_embeddings')
        rows = cursor.fetchall()
        conn.close()
        
        embeddings_dict = {}
        for student_id, embedding_json in rows:
            embedding = json.loads(embedding_json)
            if student_id not in embeddings_dict:
                embeddings_dict[student_id] = []
            embeddings_dict[student_id].append(np.array(embedding))
        
        return embeddings_dict
    
    def mark_attendance(self, student_id, confidence):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            'INSERT INTO attendance (student_id, confidence) VALUES (?, ?)',
            (student_id, confidence)
        )
        conn.commit()
        conn.close()
