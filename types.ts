export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  role: 'ADMIN' | 'OPERATOR' | 'VIEWER';
  authProvider: 'GOOGLE' | 'GITHUB' | 'LOCAL';
  sessionStartedAt: number;
}

export type EnrollmentType = 'STUDENT' | 'STAFF' | 'VISITOR';
export type IdentityStatus = 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
export type DeviceRole = 'ENTRY_GATE' | 'CLASSROOM' | 'LAB' | 'OFFICE';
export type DeviceMode = 'ATTENDANCE' | 'REGISTRATION' | 'DISABLED';

export interface FaceRecord {
  id: string;
  name: string;
  studentId: string;
  department?: string;
  enrollmentType: EnrollmentType;
  status: IdentityStatus;
  registeredAt: number;
  embeddingsCount: number;
  metadata: {
    front: string;
    left: string;
    right: string;
  };
}

export interface AttendanceEntry {
  id: string;
  studentId: string;
  personName: string;
  timestamp: number;
  confidence: number;
  status: 'PRESENT' | 'ALREADY_MARKED';
  sessionId: string;
  deviceId: string;
}

export interface CameraDevice {
  id: string;
  name: string;
  location: string;
  type: 'USB' | 'IP' | 'INTEGRATED';
  role: DeviceRole;
  mode: DeviceMode;
  status: 'ONLINE' | 'OFFLINE';
  isKioskDefault: boolean;
  lastUsed: number;
}

export enum ViewState {
  LANDING = 'LANDING',
  TECHNOLOGY = 'TECHNOLOGY',
  PRIVACY = 'PRIVACY',
  COMPLIANCE = 'COMPLIANCE',
  AUTH = 'AUTH',
  DASHBOARD = 'DASHBOARD',
  REGISTER = 'REGISTER',
  ATTENDANCE = 'ATTENDANCE',
  HISTORY = 'HISTORY',
  STUDENTS = 'STUDENTS',
  KIOSK = 'KIOSK',
  DEVICES = 'DEVICES',
  PROFILE = 'PROFILE'
}