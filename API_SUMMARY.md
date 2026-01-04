# VisageTrack - 20 Cloud Functions API Summary

## Project Status: ✅ DEPLOYED

**Date**: January 1, 2026  
**Project**: VisageTrack Attendance System  
**Platform**: Firebase Cloud Functions (Python 3.11)  
**Region**: us-central1  
**Project ID**: shruti-10a50  

---

## Complete API List (20 Functions)

### Category Breakdown

#### 🔐 Authentication (4 APIs)
1. **signup** - Create new account with email/password
2. **login** - Login with email/password
3. **google** - Login with Google OAuth token
4. **updateUser** - Update user profile

#### 👥 Student Management (5 APIs)
5. **register** - Register new student
6. **listStudents** - List all students
7. **getStudent** - Get student details
8. **updateStudent** - Update student info
9. **deleteStudent** - Delete student (cascades)

#### 📸 Face Enrollment (1 API)
10. **enroll** - Enroll student face embeddings

#### 📋 Attendance (4 APIs)
11. **listAttendance** - List all attendance records
12. **today** - Get today's attendance
13. **latest** - Get latest attendance for student
14. **sync** - Record/sync attendance

#### 🎥 Device Management (3 APIs)
15. **listDevices** - List devices
16. **registerDevice** - Register device/camera
17. **deleteDevice** - Delete device

#### 📊 Analytics (1 API)
18. **stats** - Get system statistics

#### 🔴 Live Processing (1 API)
19. **liveAttendance** - Process live face embeddings

#### 🏥 System (1 API)
20. **health** - Health check

---

## Quick Start

### Base URL
```
https://us-central1-shruti-10a50.cloudfunctions.net
```

### Test Signup (Public API - No Auth Required)
```powershell
curl -X POST "https://us-central1-shruti-10a50.cloudfunctions.net/signup" `
  -H "Content-Type: application/json" `
  -d '{"data": {"name": "John Doe", "email": "john@example.com", "password": "Test@123"}}'
```

### Test Protected API (Requires Auth Token)
```powershell
curl -X POST "https://us-central1-shruti-10a50.cloudfunctions.net/listStudents" `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer <TOKEN_FROM_LOGIN>" `
  -d '{"data": {}}'
```

---

## API Documentation Files

1. **API_DOCUMENTATION.md** - Full API reference with all endpoints
2. **API_QUICK_REFERENCE.txt** - Quick lookup table
3. **CURL_COMMANDS.ps1** - All 20 curl test commands
4. **API_Test.ps1** - Structured API configuration

---

## Authentication Flow

```
1. Call signup or login (no auth needed)
   ↓
2. Receive user object with ID
   ↓
3. Use ID as auth token for protected endpoints
   ↓
4. Include "Authorization: Bearer <TOKEN>" header
```

---

## API Categories by Authentication

### Public APIs (No Auth Required - 3)
- signup
- login
- google
- health

### Protected APIs (Auth Required - 16)
- All student management functions
- All attendance functions
- All device functions
- Face enrollment
- Live attendance
- Statistics
- Update user

---

## Response Format

All responses are JSON. Protected endpoints include Firebase authentication.

**Success Response**:
```json
{
  "status": "success",
  "data": { ... }
}
```

**Error Response**:
```json
{
  "error": "Error message",
  "code": "ERROR_CODE"
}
```

---

## Key Features

✅ **Firebase Authentication** - Secure user management  
✅ **Cloud Firestore** - Scalable database  
✅ **Face Embeddings** - Client-side computation  
✅ **Attendance Tracking** - Real-time sync  
✅ **Device Management** - Multi-camera support  
✅ **Analytics** - System statistics  
✅ **Cascade Deletion** - Data integrity  

---

## Files Created

```
/visagetrack/
├── API_DOCUMENTATION.md      (Full documentation)
├── API_QUICK_REFERENCE.txt   (Quick lookup)
├── CURL_COMMANDS.ps1         (Test commands)
├── API_Test.ps1              (API configuration)
└── functions/
    ├── main.py               (Entry point)
    ├── auth.py               (4 auth functions)
    ├── students.py           (5 student functions)
    ├── attendance.py         (4 attendance functions)
    ├── enroll.py             (1 enrollment function)
    ├── devices.py            (3 device functions)
    ├── stats.py              (1 stats function)
    └── ws_attendance.py      (1 live function)
```

---

## Deployment Commands

```bash
# Deploy functions
firebase deploy --only functions

# List functions
firebase functions:list

# View logs
firebase functions:log
```

---

## Notes

- All functions use Firebase Admin SDK
- Firestore for data persistence
- Client-side face detection (not server-side)
- Python 3.11 runtime
- 512MB memory for enroll function (face processing)
- 256MB for all other functions

---

**Last Updated**: 2026-01-01  
**Status**: ✅ All 20 APIs Deployed and Ready
