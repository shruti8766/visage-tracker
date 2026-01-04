# api/dependencies.py
"""
Dependencies for the Face Attendance API
"""
from fastapi import Depends, HTTPException, status, UploadFile, File
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import Optional, List, Dict, Any
import jwt
from datetime import datetime, timedelta
import os
from database import Database
import cv2
import numpy as np
from io import BytesIO
from PIL import Image
import base64

# Security
security = HTTPBearer()

# JWT Configuration
JWT_SECRET = os.getenv("JWT_SECRET", "your-secret-key-change-in-production")
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

# Database instance
db = Database()


class AuthDependencies:
    """Authentication and authorization dependencies"""
    
    @staticmethod
    def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
        """Create JWT access token"""
        to_encode = data.copy()
        
        if expires_delta:
            expire = datetime.utcnow() + expires_delta
        else:
            expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
        
        to_encode.update({"exp": expire})
        encoded_jwt = jwt.encode(to_encode, JWT_SECRET, algorithm=JWT_ALGORITHM)
        return encoded_jwt
    
    @staticmethod
    def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
        """Verify JWT token"""
        try:
            token = credentials.credentials
            payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
            return payload
        except jwt.ExpiredSignatureError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token has expired"
            )
        except jwt.InvalidTokenError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token"
            )
    
    @staticmethod
    def get_current_user(payload: dict = Depends(verify_token)):
        """Get current user from token payload"""
        # In a real application, you would fetch user from database
        # For now, return the payload data
        return payload


class ValidationDependencies:
    """Input validation dependencies"""
    
    @staticmethod
    def validate_student_id(student_id: str):
        """Validate student ID format"""
        if not student_id or len(student_id) < 3:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Student ID must be at least 3 characters long"
            )
        
        # Alphanumeric check
        if not student_id.isalnum():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Student ID can only contain letters and numbers"
            )
        
        return student_id
    
    @staticmethod
    def validate_student_name(name: str):
        """Validate student name"""
        if not name or len(name) < 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Name must be at least 2 characters long"
            )
        
        # Basic name validation (allow letters, spaces, hyphens, apostrophes)
        if not all(c.isalpha() or c.isspace() or c in "-'" for c in name):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Name can only contain letters, spaces, hyphens, and apostrophes"
            )
        
        return name.strip()
    
    @staticmethod
    def validate_capture_duration(duration: int):
        """Validate capture duration"""
        if duration < 10 or duration > 120:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Capture duration must be between 10 and 120 seconds"
            )
        return duration
    
    @staticmethod
    def validate_date(date_str: str):
        """Validate date string"""
        try:
            return datetime.strptime(date_str, "%Y-%m-%d").date()
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid date format. Use YYYY-MM-DD"
            )
    
    @staticmethod
    def validate_pagination(page: int, limit: int):
        """Validate pagination parameters"""
        if page < 1:
            page = 1
        if limit < 1 or limit > 100:
            limit = min(max(limit, 1), 100)  # Cap at 100
        return page, limit


class FileDependencies:
    """File and image processing dependencies"""
    
    @staticmethod
    async def validate_image_file(file: UploadFile = File(...)):
        """Validate uploaded image file"""
        # Check file extension
        allowed_extensions = {'.jpg', '.jpeg', '.png', '.bmp', '.gif'}
        file_extension = os.path.splitext(file.filename)[1].lower()
        
        if file_extension not in allowed_extensions:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File type not allowed. Allowed types: {', '.join(allowed_extensions)}"
            )
        
        # Check file size (max 5MB)
        max_size = 5 * 1024 * 1024  # 5MB
        file.file.seek(0, 2)  # Seek to end
        file_size = file.file.tell()
        file.file.seek(0)  # Reset to beginning
        
        if file_size > max_size:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File size too large. Maximum size is 5MB"
            )
        
        # Verify it's actually an image
        try:
            contents = await file.read()
            # Try to open with PIL
            image = Image.open(BytesIO(contents))
            image.verify()  # Verify it's a valid image
            
            # Reset file pointer
            await file.seek(0)
            
            return file
        except Exception:
            raise HTTPException(
                status_code=status.HTP_400_BAD_REQUEST,
                detail="Invalid image file"
            )
    
    @staticmethod
    def process_image_file(file: UploadFile):
        """Process image file to OpenCV format"""
        try:
            # Read file content
            contents = file.file.read()
            nparr = np.frombuffer(contents, np.uint8)
            
            # Decode image
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if img is None:
                raise ValueError("Failed to decode image")
            
            return img
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Failed to process image: {str(e)}"
            )
    
    @staticmethod
    def validate_base64_image(image_data: str):
        """Validate and decode base64 image string"""
        try:
            # Check if it's a data URL
            if 'base64,' in image_data:
                image_data = image_data.split('base64,')[1]
            
            # Decode base64
            img_bytes = base64.b64decode(image_data)
            
            # Convert to numpy array
            nparr = np.frombuffer(img_bytes, np.uint8)
            
            # Decode to OpenCV image
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if img is None:
                raise ValueError("Invalid image data")
            
            return img
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid image data: {str(e)}"
            )


class DatabaseDependencies:
    """Database related dependencies"""
    
    @staticmethod
    def get_db():
        """Get database connection"""
        return db
    
    @staticmethod
    def check_student_exists(student_id: str):
        """Check if student exists in database"""
        conn = db.conn
        cursor = conn.cursor()
        
        cursor.execute(
            "SELECT id FROM students WHERE id = ?",
            (student_id,)
        )
        
        exists = cursor.fetchone() is not None
        conn.close()
        
        if not exists:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Student with ID {student_id} not found"
            )
        
        return student_id
    
    @staticmethod
    def ensure_student_not_exists(student_id: str):
        """Ensure student does not exist in database"""
        conn = db.conn
        cursor = conn.cursor()
        
        cursor.execute(
            "SELECT id FROM students WHERE id = ?",
            (student_id,)
        )
        
        exists = cursor.fetchone() is not None
        conn.close()
        
        if exists:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Student with ID {student_id} already exists"
            )
        
        return student_id
    
    @staticmethod
    def get_student_with_embeddings(student_id: str):
        """Get student with their embeddings"""
        # Check if student exists
        DatabaseDependencies.check_student_exists(student_id)
        
        # Get embeddings
        embeddings = db.get_student_embeddings(student_id)
        
        if not embeddings:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Student {student_id} has no face embeddings"
            )
        
        return student_id


class RateLimitingDependencies:
    """Rate limiting dependencies"""
    
    # Simple in-memory rate limiting (for production, use Redis)
    _requests = {}
    
    @staticmethod
    def rate_limit(limit: int = 100, window: int = 60):
        """Simple rate limiting decorator"""
        def rate_limiter(client_ip: str = Depends(lambda: "default")):
            current_time = datetime.now().timestamp()
            
            # Clean old entries
            RateLimitingDependencies._requests = {
                ip: [(time, count) for time, count in requests 
                     if current_time - time < window]
                for ip, requests in RateLimitingDependencies._requests.items()
            }
            
            # Get client requests
            if client_ip not in RateLimitingDependencies._requests:
                RateLimitingDependencies._requests[client_ip] = []
            
            client_requests = RateLimitingDependencies._requests[client_ip]
            
            # Count requests in window
            request_count = sum(count for _, count in client_requests)
            
            if request_count >= limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please try again later.",
                    headers={"Retry-After": str(window)}
                )
            
            # Add new request
            client_requests.append((current_time, 1))
            
            # Keep only last window seconds
            RateLimitingDependencies._requests[client_ip] = [
                (time, count) for time, count in client_requests 
                if current_time - time < window
            ]
            
            return True
        return rate_limiter


# Dependency shortcuts for easy import
get_current_user = AuthDependencies.get_current_user
verify_token = AuthDependencies.verify_token
create_access_token = AuthDependencies.create_access_token
validate_image_file = FileDependencies.validate_image_file
process_image_file = FileDependencies.process_image_file
validate_student_id = ValidationDependencies.validate_student_id
validate_student_name = ValidationDependencies.validate_student_name
check_student_exists = DatabaseDependencies.check_student_exists
get_db = DatabaseDependencies.get_db
rate_limit = RateLimitingDependencies.rate_limit