# api/main.py
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, FileResponse
from contextlib import asynccontextmanager
import uvicorn
import sys
import os

# Add parent directory to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database import Database
from api.sockets import ConnectionManager

# Global instances
db = Database()
manager = ConnectionManager()

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    print("="*60)
    print("🚀 Face Attendance System API Starting...")
    print("="*60)
    print("✓ Database initialized")
    print("✓ Connection manager ready")
    print("✓ API endpoints ready")
    print("="*60)
    yield
    # Cleanup
    print("\n🔴 Shutting down Face Attendance System API...")

app = FastAPI(
    title="Face Attendance System API",
    description="Real-time face recognition-based attendance system with WebSocket support",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Import routes after app creation
from api1 import routes
app.include_router(routes.router)

# Mount static files
try:
    app.mount("/static", StaticFiles(directory="web/static"), name="static")
except RuntimeError:
    pass  # Directory doesn't exist yet

@app.get("/", response_class=HTMLResponse)
async def home():
    """Serve the simple web interface"""
    try:
        with open("web/templates/simple.html", "r", encoding="utf-8") as f:
            html_content = f.read()
        return HTMLResponse(content=html_content)
    except FileNotFoundError:
        return HTMLResponse(content="""
        <html>
            <head><title>Face Attendance System</title></head>
            <body>
                <h1>Face Attendance System</h1>
                <p>Frontend not found. Please ensure web/templates/simple.html exists.</p>
                <p>API is running at <a href="/docs">/docs</a></p>
            </body>
        </html>
        """)

@app.get("/advanced", response_class=HTMLResponse)
async def advanced_view():
    """Serve the advanced web interface"""
    try:
        with open("web/templates/index.html", "r", encoding="utf-8") as f:
            html_content = f.read()
        return HTMLResponse(content=html_content)
    except FileNotFoundError:
        return HTMLResponse(content="<h1>Advanced view not found</h1>")

# WebSocket endpoints
@app.websocket("/ws/attendance")
async def websocket_attendance(websocket: WebSocket):
    """WebSocket for real-time attendance monitoring"""
    from api.sockets import handle_attendance_stream
    await handle_attendance_stream(websocket, manager)

@app.websocket("/ws/registration")
async def websocket_registration(websocket: WebSocket):
    """WebSocket for real-time student registration"""
    from api.sockets import handle_registration_stream
    await handle_registration_stream(websocket, manager)

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "message": "Face Attendance System API is running",
        "version": "1.0.0"
    }

if __name__ == "__main__":
    print("\n" + "="*60)
    print("Starting Face Attendance System API Server")
    print("="*60)
    print("📡 Server: http://localhost:8000")
    print("📚 API Docs: http://localhost:8000/docs")
    print("🌐 WebSocket (Attendance): ws://localhost:8000/ws/attendance")
    print("🌐 WebSocket (Registration): ws://localhost:8000/ws/registration")
    print("="*60 + "\n")
    
    uvicorn.run(
        "api.main:app", 
        host="0.0.0.0", 
        port=8000, 
        reload=True,
        log_level="info"
    )