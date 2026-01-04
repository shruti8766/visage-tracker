# attendance_enhanced_final.py - ENHANCED WITH IMMEDIATE TERMINAL FEEDBACK
import cv2
import insightface
import numpy as np
from database import Database
import time
from datetime import datetime
import json
from collections import defaultdict
import os
import sqlite3
import sys

class EnhancedAttendanceSystem:
    def __init__(self):
        print("Initializing Enhanced Attendance System...")
        
        # Load face recognition model
        self.model = insightface.app.FaceAnalysis(
            name='buffalo_l',
            providers=['CPUExecutionProvider']
        )
        self.model.prepare(ctx_id=-1, det_size=(640, 640))
        
        # Database
        self.db = Database()
        
        # Load all registered students with metadata
        self.embeddings_db = self.load_embeddings_with_metadata()
        print(f"✓ Loaded {len(self.embeddings_db)} registered students")
        
        # Get today's already marked students
        self.marked_today = self.get_todays_marked_students()
        print(f"✓ Already marked today: {list(self.marked_today)}")
        
        # Statistics
        self.session_stats = {
            'total_frames': 0,
            'faces_detected': 0,
            'recognitions': 0,
            'new_attendances': 0,
            'start_time': time.time()
        }
        
        # Settings
        self.confidence_threshold = 0.55  # Lower threshold for more samples
        
        # Display setup
        self.setup_terminal_display()
        
        print("\n" + "="*70)
        print("🎥 ENHANCED ATTENDANCE SYSTEM - READY!")
        print("="*70)
        print("Camera will auto-mark attendance and show immediate feedback")
        print("Each student marked ONCE per day with timestamp")
        print("="*70)
    
    def setup_terminal_display(self):
        """Setup terminal for better display"""
        os.system('cls' if os.name == 'nt' else 'clear')
        print("\n" + "="*70)
        print("LIVE ATTENDANCE TERMINAL")
        print("="*70)
    
    def load_embeddings_with_metadata(self):
        """Load embeddings with their pose metadata"""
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
                # Fallback
                embedding = np.array(json.loads(embedding_json))
                embeddings_dict[student_id].append({
                    'embedding': embedding,
                    'pose': 'legacy'
                })
        
        # Print student details
        for student_id, emb_list in embeddings_dict.items():
            print(f"  {student_id}: {len(emb_list)} face samples")
        
        return embeddings_dict
    
    def get_todays_marked_students(self):
        """Get students already marked today from database"""
        conn = sqlite3.connect(self.db.db_path)

        cursor = conn.cursor()
        cursor.execute('''
            SELECT DISTINCT student_id FROM attendance 
            WHERE DATE(timestamp) = DATE('now')
        ''')
        marked = {row[0] for row in cursor.fetchall()}
        conn.close()
        return marked
    
    def cosine_similarity(self, a, b):
        """Calculate cosine similarity between two vectors"""
        return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))
    
    def recognize_face_enhanced(self, embedding):
        """Enhanced recognition using all embeddings for each student"""
        best_student = None
        best_confidence = 0
        best_pose = ""
        
        for student_id, emb_list in self.embeddings_db.items():
            for emb_data in emb_list:
                confidence = self.cosine_similarity(embedding, emb_data['embedding'])
                if confidence > best_confidence:
                    best_confidence = confidence
                    best_student = student_id
                    best_pose = emb_data['pose']
        
        # Dynamic threshold based on number of samples
        if best_student and len(self.embeddings_db[best_student]) >= 10:
            threshold = self.confidence_threshold - 0.05  # More data = lower threshold
        else:
            threshold = self.confidence_threshold
        
        if best_confidence > threshold:
            return best_student, best_confidence, best_pose
        
        return None, best_confidence, ""
    
    def get_student_name(self, student_id):
        """Get student name from database"""
        conn = sqlite3.connect(self.db.db_path)

        cursor = conn.cursor()
        cursor.execute('SELECT name FROM students WHERE id = ?', (student_id,))
        result = cursor.fetchone()
        conn.close()
        return result[0] if result else student_id
    
    def mark_attendance_with_feedback(self, student_id, confidence, pose_type=""):
        """Mark attendance with immediate terminal feedback"""
        try:
            # Get student name
            student_name = self.get_student_name(student_id)
            
            # Mark in database
            self.db.mark_attendance(student_id, confidence)
            
            # Add to today's marked list
            self.marked_today.add(student_id)
            
            # Get current timestamp
            timestamp = datetime.now().strftime("%H:%M:%S")
            
            # Show immediate terminal feedback
            self.show_terminal_feedback(student_name, student_id, timestamp, confidence, pose_type)
            
            # Update session stats
            self.session_stats['new_attendances'] += 1
            
            return True
            
        except Exception as e:
            print(f"\n❌ Error marking attendance: {e}")
            return False
    
    def show_terminal_feedback(self, name, student_id, timestamp, confidence, pose_type=""):
        """Show beautiful terminal feedback when attendance is marked"""
        # Clear previous feedback lines
        sys.stdout.write("\033[F" * 8)  # Move cursor up 8 lines
        
        print("\n" + "═" * 70)
        print(f"✅ ATTENDANCE MARKED! - {timestamp}")
        print("═" * 70)
        print(f"   👤 Student: {name} ({student_id})")
        print(f"   🎯 Confidence: {confidence:.2%}")
        print(f"   📊 Pose: {pose_type if pose_type else 'Unknown'}")
        print(f"   📍 Status: {'FIRST TIME TODAY' if self.session_stats['new_attendances'] == 1 else 'ALREADY MARKED'}")
        print("═" * 70)
        
        # Show today's attendance summary
        self.show_today_summary()
    
    def show_today_summary(self):
        """Show today's attendance summary"""
        conn = sqlite3.connect(self.db.db_path)

        cursor = conn.cursor()
        
        cursor.execute('''
            SELECT s.name, a.timestamp, a.confidence 
            FROM attendance a
            JOIN students s ON a.student_id = s.id
            WHERE DATE(a.timestamp) = DATE('now')
            ORDER BY a.timestamp DESC
            LIMIT 5
        ''')
        
        recent = cursor.fetchall()
        conn.close()
        
        print(f"\n📋 TODAY'S ATTENDANCE ({len(self.marked_today)}/{len(self.embeddings_db)}):")
        print("─" * 40)
        
        if recent:
            for name, timestamp, confidence in recent:
                time_only = timestamp.split()[1] if ' ' in timestamp else timestamp
                print(f"   • {time_only} - {name} ({confidence:.2%})")
        else:
            print("   No attendance yet today")
        
        print("─" * 40)
        print(f"   🎥 Live: {self.session_stats['faces_detected']} faces | {self.session_stats['recognitions']} recogs")
        print("═" * 70 + "\n")
    
    def show_live_stats_on_frame(self, frame, faces_count, recognized_count):
        """Show live statistics on the video frame"""
        display_frame = frame.copy()
        
        # Status bar at top
        cv2.rectangle(display_frame, (0, 0), (640, 130), (40, 40, 40), -1)
        
        # Show stats with icons
        stats = [
            f"Students: {len(self.embeddings_db)}",
            f"Marked Today: {len(self.marked_today)}",
            f"Faces: {faces_count}",
            f"Recog: {recognized_count}/{faces_count if faces_count > 0 else 0}"
        ]
        
        for i, stat in enumerate(stats):
            y_pos = 30 + (i * 25)
            cv2.putText(display_frame, stat, (10, y_pos), 
                       cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 1)
        
        # Current time
        current_time = datetime.now().strftime("%H:%M:%S")
        cv2.putText(display_frame, f"Time: {current_time}", (450, 30),
                   cv2.FONT_HERSHEY_SIMPLEX, 0.5, (200, 200, 100), 1)
        
        # Status indicator
        status_color = (0, 255, 0) if recognized_count > 0 else (0, 165, 255)
        status_text = "READY" if recognized_count > 0 else "WAITING"
        cv2.putText(display_frame, f"Status: {status_text}", (450, 60),
                   cv2.FONT_HERSHEY_SIMPLEX, 0.5, status_color, 1)
        
        # Instructions
        cv2.putText(display_frame, "Press 'q' to quit | 's' for stats | 'r' to refresh", 
                   (10, 110), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (200, 200, 0), 1)
        
        return display_frame
    
    def draw_face_info(self, frame, bbox, student_id, confidence, pose_type, is_marked):
        """Draw detailed face information on frame"""
        # Choose color
        if is_marked:
            color = (0, 180, 0)  # Darker green for already marked
        elif student_id:
            color = (0, 255, 0)  # Bright green for recognized
        else:
            color = (0, 0, 255)  # Red for unknown
        
        # Draw bounding box
        cv2.rectangle(frame, (bbox[0], bbox[1]), (bbox[2], bbox[3]), color, 2)
        
        # Draw info box above face
        info_y = bbox[1] - 10
        
        # Student info
        if student_id:
            name = self.get_student_name(student_id)
            label = f"{name} ({confidence:.1%})"
            
            # Status indicator
            status = "✓ Marked" if is_marked else "✓ Ready"
            status_color = (0, 255, 0) if is_marked else (0, 255, 255)
            
            cv2.putText(frame, label, (bbox[0], info_y),
                       cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)
            cv2.putText(frame, status, (bbox[0], info_y - 20),
                       cv2.FONT_HERSHEY_SIMPLEX, 0.4, status_color, 1)
            
            # Pose type if available
            if pose_type and pose_type != 'legacy':
                cv2.putText(frame, f"Pose: {pose_type}", (bbox[0], bbox[3] + 15),
                           cv2.FONT_HERSHEY_SIMPLEX, 0.4, (255, 255, 200), 1)
        else:
            cv2.putText(frame, f"Unknown ({confidence:.1%})", (bbox[0], info_y),
                       cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)
        
        # Draw confidence bar
        bar_width = 60
        bar_height = 6
        bar_x = bbox[0]
        bar_y = bbox[3] + 5
        
        filled_width = int(bar_width * min(confidence, 1.0))
        
        # Background bar
        cv2.rectangle(frame, (bar_x, bar_y), (bar_x + bar_width, bar_y + bar_height),
                     (100, 100, 100), -1)
        
        # Filled bar
        bar_color = (0, int(255 * confidence), int(255 * (1 - confidence)))
        cv2.rectangle(frame, (bar_x, bar_y), (bar_x + filled_width, bar_y + bar_height),
                     bar_color, -1)
        
        # Confidence percentage
        cv2.putText(frame, f"{confidence:.0%}", (bar_x + bar_width + 5, bar_y + bar_height),
                   cv2.FONT_HERSHEY_SIMPLEX, 0.3, (255, 255, 255), 1)
    
    def run(self):
        """Main camera loop with immediate feedback"""
        cap = cv2.VideoCapture(0)
        
        if not cap.isOpened():
            print("❌ Error: Cannot open camera!")
            return
        
        print("\n🎥 Starting camera... Look directly at the camera!")
        print("System will automatically mark attendance when recognized.")
        print("\n" + "="*70)
        
        frame_count = 0
        last_terminal_update = time.time()
        
        # Initial terminal display
        self.show_today_summary()
        
        while True:
            ret, frame = cap.read()
            if not ret:
                print("❌ Failed to grab frame")
                break
            
            # Flip for mirror view
            frame = cv2.flip(frame, 1)
            frame_count += 1
            self.session_stats['total_frames'] += 1
            
            # Process every 3rd frame to reduce CPU load
            should_process = (frame_count % 3 == 0)
            
            if should_process:
                # Detect faces
                faces = self.model.get(frame)
                self.session_stats['faces_detected'] += len(faces)
                
                recognized_in_frame = 0
                
                for face in faces:
                    bbox = face.bbox.astype(int)
                    embedding = face.embedding
                    
                    # Recognize face
                    student_id, confidence, pose_type = self.recognize_face_enhanced(embedding)
                    
                    if student_id:
                        self.session_stats['recognitions'] += 1
                        recognized_in_frame += 1
                        
                        # Check if already marked today
                        is_already_marked = student_id in self.marked_today
                        
                        # If not marked and confidence is good, mark attendance
                        if not is_already_marked and confidence > self.confidence_threshold:
                            self.mark_attendance_with_feedback(student_id, confidence, pose_type)
                            is_already_marked = True  # Update for display
                    
                    # Draw face information on frame
                    self.draw_face_info(frame, bbox, student_id, confidence, pose_type, 
                                       is_already_marked if 'is_already_marked' in locals() else False)
                
                # Update terminal stats periodically (every 2 seconds)
                current_time = time.time()
                if current_time - last_terminal_update > 2:
                    self.update_terminal_stats()
                    last_terminal_update = current_time
            
            # Show live stats on frame
            display_frame = self.show_live_stats_on_frame(frame, 
                                                         len(faces) if 'faces' in locals() else 0,
                                                         recognized_in_frame if 'recognized_in_frame' in locals() else 0)
            
            # Display the frame
            cv2.imshow('Enhanced Attendance - AUTO MARK', display_frame)
            
            # Handle keyboard input
            key = cv2.waitKey(1) & 0xFF
            if key == ord('q'):
                break
            elif key == ord('s'):
                self.show_detailed_statistics()
            elif key == ord('r'):
                self.refresh_marked_list()
                print("\n✓ Refreshed marked students list")
            elif key == ord('c'):
                self.clear_terminal()
        
        # Cleanup
        cap.release()
        cv2.destroyAllWindows()
        
        # Show final summary
        self.show_final_summary()
    
    def update_terminal_stats(self):
        """Update terminal with live stats"""
        elapsed = time.time() - self.session_stats['start_time']
        fps = self.session_stats['total_frames'] / elapsed if elapsed > 0 else 0
        
        print(f"\n📈 LIVE STATS: {self.session_stats['faces_detected']} faces | " +
              f"{self.session_stats['recognitions']} recogs | " +
              f"{self.session_stats['new_attendances']} new marks | " +
              f"{fps:.1f} FPS")
    
    def clear_terminal(self):
        """Clear terminal and show header"""
        os.system('cls' if os.name == 'nt' else 'clear')
        print("\n" + "="*70)
        print("LIVE ATTENDANCE TERMINAL (CLEARED)")
        print("="*70)
        self.show_today_summary()
    
    def refresh_marked_list(self):
        """Refresh the list of students marked today"""
        self.marked_today = self.get_todays_marked_students()
    
    def show_detailed_statistics(self):
        """Show detailed statistics"""
        print("\n" + "="*70)
        print("📊 DETAILED STATISTICS")
        print("="*70)
        
        elapsed = time.time() - self.session_stats['start_time']
        minutes = elapsed / 60
        
        print(f"Session Duration: {minutes:.1f} minutes")
        print(f"Total Frames Processed: {self.session_stats['total_frames']}")
        print(f"Faces Detected: {self.session_stats['faces_detected']}")
        print(f"Successful Recognitions: {self.session_stats['recognitions']}")
        print(f"New Attendances Marked: {self.session_stats['new_attendances']}")
        
        if self.session_stats['total_frames'] > 0:
            detection_rate = (self.session_stats['faces_detected'] / self.session_stats['total_frames']) * 100
            recognition_rate = (self.session_stats['recognitions'] / max(1, self.session_stats['faces_detected'])) * 100
            print(f"Face Detection Rate: {detection_rate:.1f}%")
            print(f"Recognition Success Rate: {recognition_rate:.1f}%")
        
        print(f"\nRegistered Students: {len(self.embeddings_db)}")
        print(f"Marked Today: {len(self.marked_today)}")
        
        # Show all students status
        conn = sqlite3.connect(self.db.db_path)

        cursor = conn.cursor()
        cursor.execute('SELECT id, name FROM students ORDER BY name')
        students = cursor.fetchall()
        
        print(f"\nStudent Status:")
        for student_id, name in students:
            if student_id in self.marked_today:
                # Get marking time
                cursor.execute('''
                    SELECT timestamp FROM attendance 
                    WHERE student_id = ? AND DATE(timestamp) = DATE('now')
                    ORDER BY timestamp DESC LIMIT 1
                ''', (student_id,))
                result = cursor.fetchone()
                time_str = result[0].split()[1][:8] if result else "Unknown"
                print(f"  ✅ {name} - Marked at {time_str}")
            else:
                print(f"  ❌ {name} - Not marked yet")
        
        conn.close()
        print("="*70 + "\n")
    
    def show_final_summary(self):
        """Show final summary when system stops"""
        print("\n" + "="*70)
        print("🎬 SESSION ENDED - FINAL REPORT")
        print("="*70)
        
        self.show_detailed_statistics()
        
        # Export suggestion
        print("\n💡 SUGGESTIONS:")
        print("1. Run 'python view_attendance_simple.py' to view attendance")
        print("2. Run 'python export_attendance.py' to export to CSV")
        print("3. Run 'python register_continuous.py' to add more students")
        print("="*70)

def main():
    # Create and run the system
    system = EnhancedAttendanceSystem()
    system.run()

if __name__ == "__main__":
    main()