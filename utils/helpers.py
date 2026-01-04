# utils/helpers.py
"""
Utility helper functions for the Face Attendance System
"""
import cv2
import numpy as np
from datetime import datetime, timedelta
import json
import base64
from io import BytesIO
from PIL import Image
import hashlib
import os
from typing import List, Dict, Any, Tuple, Optional, Union
import sqlite3


class ImageHelper:
    """Helper functions for image processing"""
    
    @staticmethod
    def resize_image(image: np.ndarray, max_width: int = 800, max_height: int = 600) -> np.ndarray:
        """Resize image while maintaining aspect ratio"""
        height, width = image.shape[:2]
        
        if width > max_width or height > max_height:
            scaling_factor = min(max_width / width, max_height / height)
            new_width = int(width * scaling_factor)
            new_height = int(height * scaling_factor)
            
            image = cv2.resize(image, (new_width, new_height), interpolation=cv2.INTER_AREA)
        
        return image
    
    @staticmethod
    def enhance_image(image: np.ndarray) -> np.ndarray:
        """Apply basic image enhancement"""
        # Convert to LAB color space to preserve color
        lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
        l, a, b = cv2.split(lab)
        
        # Apply CLAHE to L-channel
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        cl = clahe.apply(l)
        
        # Merge the CLAHE enhanced L-channel back with A and B channels
        enhanced_lab = cv2.merge((cl, a, b))
        
        # Convert back to BGR color space
        enhanced_image = cv2.cvtColor(enhanced_lab, cv2.COLOR_LAB2BGR)
        
        return enhanced_image
    
    @staticmethod
    def detect_and_align_face(image: np.ndarray, face_bbox) -> Optional[np.ndarray]:
        """Extract and align face region"""
        try:
            x1, y1, x2, y2 = map(int, face_bbox)
            
            # Add padding
            padding = 20
            x1 = max(0, x1 - padding)
            y1 = max(0, y1 - padding)
            x2 = min(image.shape[1], x2 + padding)
            y2 = min(image.shape[0], y2 + padding)
            
            # Extract face
            face = image[y1:y2, x1:x2]
            
            if face.size == 0:
                return None
            
            # Resize to standard size
            face = cv2.resize(face, (112, 112), interpolation=cv2.INTER_AREA)
            
            return face
        except Exception:
            return None
    
    @staticmethod
    def image_to_base64(image: np.ndarray, format: str = 'JPEG') -> str:
        """Convert OpenCV image to base64 string"""
        # Convert BGR to RGB
        if len(image.shape) == 3:
            image_rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
        else:
            image_rgb = image
        
        # Convert to PIL Image
        pil_image = Image.fromarray(image_rgb)
        
        # Convert to base64
        buffered = BytesIO()
        pil_image.save(buffered, format=format)
        img_str = base64.b64encode(buffered.getvalue()).decode()
        
        return f"data:image/{format.lower()};base64,{img_str}"
    
    @staticmethod
    def base64_to_image(base64_str: str) -> np.ndarray:
        """Convert base64 string to OpenCV image"""
        # Remove data URL prefix if present
        if 'base64,' in base64_str:
            base64_str = base64_str.split('base64,')[1]
        
        # Decode base64
        img_bytes = base64.b64decode(base64_str)
        nparr = np.frombuffer(img_bytes, np.uint8)
        
        # Decode image
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        return img
    
    @staticmethod
    def draw_face_bbox(image: np.ndarray, bbox: List[int], label: str = "", 
                      color: Tuple[int, int, int] = (0, 255, 0), 
                      confidence: float = 0.0) -> np.ndarray:
        """Draw bounding box and label on image"""
        x1, y1, x2, y2 = map(int, bbox)
        
        # Draw bounding box
        cv2.rectangle(image, (x1, y1), (x2, y2), color, 2)
        
        # Draw label background
        if label:
            font = cv2.FONT_HERSHEY_SIMPLEX
            font_scale = 0.6
            thickness = 2
            
            # Get text size
            (text_width, text_height), baseline = cv2.getTextSize(
                label, font, font_scale, thickness
            )
            
            # Draw background rectangle
            cv2.rectangle(image, 
                         (x1, y1 - text_height - 10),
                         (x1 + text_width + 10, y1),
                         color, -1)
            
            # Draw text
            cv2.putText(image, label, (x1 + 5, y1 - 5),
                       font, font_scale, (255, 255, 255), thickness)
        
        # Draw confidence bar
        if confidence > 0:
            bar_width = 60
            bar_height = 8
            bar_x = x1
            bar_y = y2 + 10
            
            # Background bar
            cv2.rectangle(image, 
                         (bar_x, bar_y),
                         (bar_x + bar_width, bar_y + bar_height),
                         (100, 100, 100), -1)
            
            # Filled bar based on confidence
            filled_width = int(bar_width * min(confidence, 1.0))
            bar_color = (0, int(255 * confidence), int(255 * (1 - confidence)))
            cv2.rectangle(image,
                         (bar_x, bar_y),
                         (bar_x + filled_width, bar_y + bar_height),
                         bar_color, -1)
            
            # Confidence text
            conf_text = f"{confidence:.0%}"
            (conf_width, conf_height), _ = cv2.getTextSize(
                conf_text, cv2.FONT_HERSHEY_SIMPLEX, 0.4, 1
            )
            cv2.putText(image, conf_text,
                       (bar_x + bar_width + 5, bar_y + conf_height),
                       cv2.FONT_HERSHEY_SIMPLEX, 0.4, (255, 255, 255), 1)
        
        return image


class DateTimeHelper:
    """Helper functions for date and time operations"""
    
    @staticmethod
    def get_current_datetime() -> datetime:
        """Get current datetime"""
        return datetime.now()
    
    @staticmethod
    def format_datetime(dt: datetime, 
                       format_str: str = "%Y-%m-%d %H:%M:%S") -> str:
        """Format datetime to string"""
        return dt.strftime(format_str)
    
    @staticmethod
    def parse_datetime(dt_str: str,
                      format_str: str = "%Y-%m-%d %H:%M:%S") -> datetime:
        """Parse string to datetime"""
        return datetime.strptime(dt_str, format_str)
    
    @staticmethod
    def get_date_range(start_date: str, end_date: str) -> List[str]:
        """Get list of dates between start and end date (inclusive)"""
        start = datetime.strptime(start_date, "%Y-%m-%d")
        end = datetime.strptime(end_date, "%Y-%m-%d")
        
        date_list = []
        current = start
        
        while current <= end:
            date_list.append(current.strftime("%Y-%m-%d"))
            current += timedelta(days=1)
        
        return date_list
    
    @staticmethod
    def get_week_dates() -> Dict[str, str]:
        """Get dates for current week (Monday to Sunday)"""
        today = datetime.now()
        start_of_week = today - timedelta(days=today.weekday())
        
        week_dates = {}
        for i in range(7):
            day = start_of_week + timedelta(days=i)
            week_dates[day.strftime("%A")] = day.strftime("%Y-%m-%d")
        
        return week_dates
    
    @staticmethod
    def is_today(date_str: str) -> bool:
        """Check if date string is today"""
        today = datetime.now().strftime("%Y-%m-%d")
        return date_str == today
    
    @staticmethod
    def get_time_ago(timestamp: datetime) -> str:
        """Get human-readable time ago string"""
        now = datetime.now()
        diff = now - timestamp
        
        if diff.days > 365:
            years = diff.days // 365
            return f"{years} year{'s' if years > 1 else ''} ago"
        elif diff.days > 30:
            months = diff.days // 30
            return f"{months} month{'s' if months > 1 else ''} ago"
        elif diff.days > 0:
            return f"{diff.days} day{'s' if diff.days > 1 else ''} ago"
        elif diff.seconds > 3600:
            hours = diff.seconds // 3600
            return f"{hours} hour{'s' if hours > 1 else ''} ago"
        elif diff.seconds > 60:
            minutes = diff.seconds // 60
            return f"{minutes} minute{'s' if minutes > 1 else ''} ago"
        else:
            return "just now"


class DataHelper:
    """Helper functions for data processing and manipulation"""
    
    @staticmethod
    def calculate_statistics(data: List[float]) -> Dict[str, float]:
        """Calculate basic statistics from a list of numbers"""
        if not data:
            return {
                "mean": 0,
                "median": 0,
                "std": 0,
                "min": 0,
                "max": 0,
                "count": 0
            }
        
        sorted_data = sorted(data)
        count = len(data)
        mean = sum(data) / count
        
        # Median
        if count % 2 == 0:
            median = (sorted_data[count//2 - 1] + sorted_data[count//2]) / 2
        else:
            median = sorted_data[count//2]
        
        # Standard deviation
        variance = sum((x - mean) ** 2 for x in data) / count
        std = variance ** 0.5
        
        return {
            "mean": mean,
            "median": median,
            "std": std,
            "min": min(data),
            "max": max(data),
            "count": count
        }
    
    @staticmethod
    def normalize_embeddings(embeddings: List[np.ndarray]) -> List[np.ndarray]:
        """Normalize face embeddings (L2 normalization)"""
        normalized = []
        for emb in embeddings:
            norm = np.linalg.norm(emb)
            if norm > 0:
                normalized.append(emb / norm)
            else:
                normalized.append(emb)
        return normalized
    
    @staticmethod
    def calculate_cosine_similarity(embedding1: np.ndarray, 
                                   embedding2: np.ndarray) -> float:
        """Calculate cosine similarity between two embeddings"""
        # Normalize embeddings
        norm1 = np.linalg.norm(embedding1)
        norm2 = np.linalg.norm(embedding2)
        
        if norm1 == 0 or norm2 == 0:
            return 0.0
        
        # Calculate cosine similarity
        similarity = np.dot(embedding1, embedding2) / (norm1 * norm2)
        
        # Clip to [-1, 1] due to floating point errors
        similarity = max(-1.0, min(1.0, similarity))
        
        return float(similarity)
    
    @staticmethod
    def find_best_match(query_embedding: np.ndarray,
                       embeddings_db: Dict[str, List[np.ndarray]],
                       threshold: float = 0.6) -> Tuple[Optional[str], float]:
        """Find best matching student for query embedding"""
        best_match = None
        best_score = 0.0
        
        for student_id, embeddings in embeddings_db.items():
            for emb in embeddings:
                score = DataHelper.calculate_cosine_similarity(query_embedding, emb)
                
                if score > best_score:
                    best_score = score
                    best_match = student_id
        
        if best_score >= threshold:
            return best_match, best_score
        
        return None, best_score
    
    @staticmethod
    def generate_student_hash(student_id: str, name: str) -> str:
        """Generate a unique hash for student"""
        data = f"{student_id}_{name}_{datetime.now().timestamp()}"
        return hashlib.md5(data.encode()).hexdigest()[:8]
    
    @staticmethod
    def sanitize_filename(filename: str) -> str:
        """Sanitize filename to remove unsafe characters"""
        # Keep only alphanumeric, dots, underscores, and hyphens
        safe_chars = "._-"
        sanitized = ''.join(
            c for c in filename 
            if c.isalnum() or c in safe_chars
        )
        return sanitized


class DatabaseHelper:
    """Helper functions for database operations"""
    
    @staticmethod
    def export_to_csv(db_path: str, table: str, 
                     output_path: str = "export.csv") -> bool:
        """Export database table to CSV file"""
        try:
            conn = sqlite3.connect(db_path)
            cursor = conn.cursor()
            
            # Get column names
            cursor.execute(f"PRAGMA table_info({table})")
            columns = [row[1] for row in cursor.fetchall()]
            
            # Get all data
            cursor.execute(f"SELECT * FROM {table}")
            rows = cursor.fetchall()
            
            conn.close()
            
            # Write to CSV
            with open(output_path, 'w', encoding='utf-8') as f:
                # Write header
                f.write(','.join(columns) + '\n')
                
                # Write data
                for row in rows:
                    # Escape commas and quotes in fields
                    escaped_row = []
                    for field in row:
                        if field is None:
                            escaped_row.append('')
                        else:
                            field_str = str(field)
                            if ',' in field_str or '"' in field_str:
                                field_str = f'"{field_str}"'
                            escaped_row.append(field_str)
                    
                    f.write(','.join(escaped_row) + '\n')
            
            return True
            
        except Exception as e:
            print(f"Error exporting to CSV: {e}")
            return False
    
    @staticmethod
    def backup_database(db_path: str, backup_dir: str = "backups") -> Optional[str]:
        """Create a backup of the database"""
        try:
            # Create backup directory if it doesn't exist
            os.makedirs(backup_dir, exist_ok=True)
            
            # Generate backup filename with timestamp
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            backup_path = os.path.join(backup_dir, f"attendance_backup_{timestamp}.db")
            
            # Copy database file
            import shutil
            shutil.copy2(db_path, backup_path)
            
            # Compress backup
            import gzip
            with open(backup_path, 'rb') as f_in:
                with gzip.open(f"{backup_path}.gz", 'wb') as f_out:
                    shutil.copyfileobj(f_in, f_out)
            
            # Remove uncompressed backup
            os.remove(backup_path)
            
            return f"{backup_path}.gz"
            
        except Exception as e:
            print(f"Error backing up database: {e}")
            return None
    
    @staticmethod
    def optimize_database(db_path: str) -> bool:
        """Optimize SQLite database (VACUUM and reindex)"""
        try:
            conn = sqlite3.connect(db_path)
            cursor = conn.cursor()
            
            # VACUUM to defragment database
            cursor.execute("VACUUM")
            
            # Reindex all tables
            cursor.execute("REINDEX")
            
            # Analyze for better query planning
            cursor.execute("ANALYZE")
            
            conn.commit()
            conn.close()
            
            return True
            
        except Exception as e:
            print(f"Error optimizing database: {e}")
            return False
    
    @staticmethod
    def get_database_stats(db_path: str) -> Dict[str, Any]:
        """Get database statistics"""
        try:
            conn = sqlite3.connect(db_path)
            cursor = conn.cursor()
            
            stats = {
                "tables": {},
                "total_size": os.path.getsize(db_path)
            }
            
            # Get all tables
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
            tables = cursor.fetchall()
            
            for table in tables:
                table_name = table[0]
                
                # Get row count
                cursor.execute(f"SELECT COUNT(*) FROM {table_name}")
                row_count = cursor.fetchone()[0]
                
                # Get table info
                cursor.execute(f"PRAGMA table_info({table_name})")
                columns = [{"name": row[1], "type": row[2]} for row in cursor.fetchall()]
                
                stats["tables"][table_name] = {
                    "row_count": row_count,
                    "columns": columns
                }
            
            conn.close()
            return stats
            
        except Exception as e:
            print(f"Error getting database stats: {e}")
            return {}


class FileHelper:
    """Helper functions for file operations"""
    
    @staticmethod
    def ensure_directory(directory: str) -> bool:
        """Ensure directory exists, create if not"""
        try:
            os.makedirs(directory, exist_ok=True)
            return True
        except Exception:
            return False
    
    @staticmethod
    def get_file_size(file_path: str) -> int:
        """Get file size in bytes"""
        try:
            return os.path.getsize(file_path)
        except Exception:
            return 0
    
    @staticmethod
    def get_file_extension(file_path: str) -> str:
        """Get file extension in lowercase"""
        return os.path.splitext(file_path)[1].lower()
    
    @staticmethod
    def generate_unique_filename(original_filename: str, 
                               directory: str = "uploads") -> str:
        """Generate unique filename to avoid conflicts"""
        FileHelper.ensure_directory(directory)
        
        # Extract name and extension
        name, ext = os.path.splitext(original_filename)
        
        # Generate timestamp
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        
        # Generate random suffix
        import random
        import string
        random_suffix = ''.join(random.choices(string.ascii_lowercase + string.digits, k=6))
        
        # Sanitize name
        safe_name = DataHelper.sanitize_filename(name)
        
        # Construct new filename
        new_filename = f"{safe_name}_{timestamp}_{random_suffix}{ext}"
        
        return os.path.join(directory, new_filename)


class ValidationHelper:
    """Helper functions for data validation"""
    
    @staticmethod
    def is_valid_email(email: str) -> bool:
        """Validate email address format"""
        import re
        pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
        return bool(re.match(pattern, email))
    
    @staticmethod
    def is_valid_phone(phone: str) -> bool:
        """Validate phone number format"""
        import re
        # Basic international phone number validation
        pattern = r'^\+?[1-9]\d{1,14}$'
        return bool(re.match(pattern, phone))
    
    @staticmethod
    def is_valid_url(url: str) -> bool:
        """Validate URL format"""
        import re
        pattern = r'^https?://(?:[-\w.]|(?:%[\da-fA-F]{2}))+'
        return bool(re.match(pattern, url))
    
    @staticmethod
    def validate_confidence(confidence: float) -> float:
        """Validate and clamp confidence value between 0 and 1"""
        return max(0.0, min(1.0, confidence))
    
    @staticmethod
    def validate_bbox(bbox: List[int], image_shape: Tuple[int, int]) -> List[int]:
        """Validate and clamp bounding box coordinates"""
        height, width = image_shape[:2]
        
        x1 = max(0, min(bbox[0], width - 1))
        y1 = max(0, min(bbox[1], height - 1))
        x2 = max(x1 + 1, min(bbox[2], width))
        y2 = max(y1 + 1, min(bbox[3], height))
        
        return [x1, y1, x2, y2]


# Singleton instances for easy import
image_helper = ImageHelper()
datetime_helper = DateTimeHelper()
data_helper = DataHelper()
db_helper = DatabaseHelper()
file_helper = FileHelper()
validation_helper = ValidationHelper()