# register_continuous.py - CONTINUOUS FACE CAPTURE REGISTRATION
import cv2
import insightface
import numpy as np
from database import Database
import time
import json
import os
from collections import defaultdict

class ContinuousRegistration:
    def __init__(self):
        print("Loading face recognition model...")
        self.model = insightface.app.FaceAnalysis(
            name='buffalo_l',
            providers=['CPUExecutionProvider']
        )
        self.model.prepare(ctx_id=-1, det_size=(640, 640))
        
        self.db = Database()
        print("Continuous Registration System Ready!")
    
    def estimate_head_pose(self, face):
        """Estimate head pose (yaw, pitch, roll) from face landmarks"""
        if not hasattr(face, 'kps') or face.kps is None:
            return 0, 0, 0
        
        # Simple pose estimation from eye and nose positions
        landmarks = face.kps  # 5 landmarks: left_eye, right_eye, nose, left_mouth, right_mouth
        
        # Calculate yaw (left-right rotation)
        left_eye = landmarks[0]
        right_eye = landmarks[1]
        nose = landmarks[2]
        
        # Horizontal distance between eyes (normalized)
        eye_distance = abs(right_eye[0] - left_eye[0])
        
        # Estimate yaw based on eye visibility and nose position
        if eye_distance < 30:  # Eyes close together = side view
            if left_eye[0] < right_eye[0]:
                yaw = -75  # Facing left
            else:
                yaw = 75   # Facing right
        else:
            # Frontal or slight angle
            center_x = (left_eye[0] + right_eye[0]) / 2
            yaw = (nose[0] - center_x) / 10  # Rough yaw estimate
        
        # Estimate pitch (up-down tilt) from eye-nose distance
        eye_y = (left_eye[1] + right_eye[1]) / 2
        pitch = (nose[1] - eye_y) / 10
        
        # Limit values
        yaw = max(-90, min(90, yaw))
        pitch = max(-45, min(45, pitch))
        
        return yaw, pitch, 0  # yaw, pitch, roll
    
    def get_pose_category(self, yaw, pitch):
        """Categorize the current head pose"""
        abs_yaw = abs(yaw)
        abs_pitch = abs(pitch)
        
        if abs_yaw < 15 and abs_pitch < 15:
            return "frontal"
        elif 15 <= abs_yaw < 45:
            if yaw > 0:
                return "slight_right"
            else:
                return "slight_left"
        elif 45 <= abs_yaw < 75:
            if yaw > 0:
                return "right_profile"
            else:
                return "left_profile"
        elif abs_yaw >= 75:
            if yaw > 0:
                return "extreme_right"
            else:
                return "extreme_left"
        elif abs_pitch >= 15:
            if pitch > 0:
                return "looking_down"
            else:
                return "looking_up"
        else:
            return "other"
    
    def capture_continuous(self, student_id, name, capture_time=30):
        """
        Continuously capture faces for specified time
        student_id: Student ID
        name: Student name  
        capture_time: Seconds to capture (default 30)
        """
        print(f"\n{'='*60}")
        print(f"CONTINUOUS REGISTRATION FOR: {name} ({student_id})")
        print(f"{'='*60}")
        
        print("\n📸 INSTRUCTIONS:")
        print("1. Sit comfortably facing the camera")
        print("2. Slowly rotate your head: LEFT → RIGHT → UP → DOWN")
        print("3. Make natural movements, no need to hold poses")
        print("4. System will automatically capture diverse angles")
        print(f"5. Total time: {capture_time} seconds")
        print(f"{'='*60}")
        
        input("\nPress ENTER when ready to start...")
        
        cap = cv2.VideoCapture(0)
        if not cap.isOpened():
            print("❌ Error: Cannot open camera!")
            return False
        
        # Statistics
        total_captured = 0
        pose_captures = defaultdict(list)  # pose -> list of embeddings
        unique_poses = set()
        
        start_time = time.time()
        last_capture_time = start_time
        capture_interval = 0.5  # Capture every 0.5 seconds
        
        print(f"\n⏱️ Starting {capture_time}-second capture session...")
        print("   Move your head slowly in all directions")
        print("   [Green box] = Capturing | [Blue box] = Face detected")
        
        while time.time() - start_time < capture_time:
            ret, frame = cap.read()
            if not ret:
                print("Failed to grab frame")
                break
            
            frame = cv2.flip(frame, 1)
            display = frame.copy()
            
            # Calculate time remaining
            elapsed = time.time() - start_time
            remaining = max(0, capture_time - elapsed)
            
            # Detect faces
            faces = self.model.get(frame)
            
            if len(faces) > 0:
                face = faces[0]
                bbox = face.bbox.astype(int)
                
                # Estimate head pose
                yaw, pitch, roll = self.estimate_head_pose(face)
                pose_category = self.get_pose_category(yaw, pitch)
                
                # Determine if we should capture this frame
                current_time = time.time()
                should_capture = (
                    (current_time - last_capture_time >= capture_interval) and
                    (pose_category not in unique_poses or 
                     len(pose_captures[pose_category]) < 3)  # Max 3 per pose
                )
                
                # Draw visualization
                if should_capture:
                    # Green = Ready to capture
                    cv2.rectangle(display, (bbox[0], bbox[1]), 
                                 (bbox[2], bbox[3]), (0, 255, 0), 3)
                    
                    # Capture the embedding
                    embedding = face.embedding
                    pose_captures[pose_category].append(embedding)
                    unique_poses.add(pose_category)
                    total_captured += 1
                    last_capture_time = current_time
                    
                    # Flash effect
                    cv2.putText(display, "CAPTURED!", (bbox[0], bbox[1]-40),
                               cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
                else:
                    # Blue = Face detected, waiting for capture
                    cv2.rectangle(display, (bbox[0], bbox[1]), 
                                 (bbox[2], bbox[3]), (255, 200, 0), 2)
                
                # Display pose info
                pose_text = f"Pose: {pose_category}"
                cv2.putText(display, pose_text, (bbox[0], bbox[1]-10),
                           cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 2)
                
                angle_text = f"Yaw: {yaw:.0f}°, Pitch: {pitch:.0f}°"
                cv2.putText(display, angle_text, (bbox[0], bbox[3]+20),
                           cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
            else:
                # No face detected
                cv2.putText(display, "NO FACE DETECTED", (50, 50),
                           cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 255), 2)
            
            # Display statistics
            stats_text = f"Captured: {total_captured} | Poses: {len(unique_poses)}"
            cv2.putText(display, stats_text, (20, 30),
                       cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
            
            time_text = f"Time: {remaining:.1f}s remaining"
            cv2.putText(display, time_text, (20, 60),
                       cv2.FONT_HERSHEY_SIMPLEX, 0.6, (200, 200, 100), 2)
            
            # Progress bar
            progress_width = int((elapsed / capture_time) * 400)
            cv2.rectangle(display, (20, 80), (20 + progress_width, 90), 
                         (0, 255, 0), -1)
            cv2.rectangle(display, (20, 80), (420, 90), (255, 255, 255), 1)
            
            # Instructions on screen
            cv2.putText(display, "Slowly move head: LEFT RIGHT UP DOWN", 
                       (20, 120), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (200, 200, 0), 1)
            
            cv2.imshow('Continuous Registration - MOVE YOUR HEAD', display)
            
            # Check for quit
            if cv2.waitKey(1) & 0xFF == ord('q'):
                print("\n⚠ Registration stopped early by user")
                break
        
        cap.release()
        cv2.destroyAllWindows()
        
        # Save all captured embeddings
        saved_count = self.save_all_embeddings(student_id, name, pose_captures)
        
        # Show summary
        self.show_summary(student_id, name, total_captured, unique_poses, saved_count)
        
        return saved_count > 0
    
    def save_all_embeddings(self, student_id, name, pose_captures):
        """Save all captured embeddings to database"""
        # Add student to database
        self.db.add_student(student_id, name)
        
        total_saved = 0
        
        for pose_category, embeddings in pose_captures.items():
            for i, embedding in enumerate(embeddings):
                # Create pose name with index
                pose_name = f"{pose_category}_{i+1}"
                
                # Enhanced data with pose information
                enhanced_data = {
                    'embedding': embedding.tolist(),
                    'pose_category': pose_category,
                    'capture_type': 'continuous',
                    'timestamp': time.time()
                }
                
                # Save to database using the existing add_embedding method
                # Pass the enhanced_data dict directly - add_embedding will handle JSON conversion
                self.db.add_embedding(student_id, enhanced_data, pose_name)
                
                total_saved += 1
        
        return total_saved

    
    def show_summary(self, student_id, name, total_captured, unique_poses, saved_count):
        """Show registration summary"""
        print(f"\n{'='*60}")
        print("✅ REGISTRATION COMPLETE!")
        print(f"{'='*60}")
        print(f"Student: {name} ({student_id})")
        print(f"Total frames captured: {total_captured}")
        print(f"Unique poses captured: {len(unique_poses)}")
        print(f"Embeddings saved to database: {saved_count}")
        
        if unique_poses:
            print(f"\nCaptured Poses:")
            for pose in sorted(unique_poses):
                print(f"  • {pose}")
        
        print(f"\n🎉 Registration successful! {name} is now ready for attendance.")
        print(f"{'='*60}")

def main():
    print("="*60)
    print("CONTINUOUS FACE REGISTRATION SYSTEM")
    print("="*60)
    print("\nThis system captures multiple face angles automatically.")
    print("Just sit and slowly move your head - no button pressing!")
    
    student_id = input("\nEnter Student ID: ").strip()
    name = input("Enter Student Name: ").strip()
    
    # Ask for capture time
    while True:
        try:
            time_input = input("Capture duration in seconds (30-60 recommended): ").strip()
            if not time_input:
                capture_time = 30
                break
            capture_time = int(time_input)
            if 10 <= capture_time <= 120:
                break
            else:
                print("Please enter between 10 and 120 seconds.")
        except ValueError:
            print("Please enter a valid number.")
    
    print(f"\nStarting {capture_time}-second continuous registration...")
    print("Remember to move your head slowly in all directions.")
    
    # Create registration system
    reg = ContinuousRegistration()
    
    # Start capture
    success = reg.capture_continuous(student_id, name, capture_time)
    
    if success:
        print(f"\n✨ {name} successfully registered with multiple angles!")
        print("This will significantly improve recognition accuracy.")
    else:
        print("\n❌ Registration failed. Please try again.")

if __name__ == "__main__":
    main()