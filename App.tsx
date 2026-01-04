// App.tsx (updated - proper kiosk handling, no auto-open, non-persistent kiosk view)
import React, { useState, useEffect } from 'react';
import { User, ViewState, FaceRecord, AttendanceEntry, CameraDevice } from './types';
import Landing from './components/Landing';
import Technology from './components/Technology';
import Privacy from './components/Privacy';
import Compliance from './components/Compliance';
import Auth from './components/Auth';
import Dashboard from './components/Dashboard';
import Sidebar from './components/Sidebar';
import RegisterFace from './components/RegisterFace';
import AttendanceTracker from './components/AttendanceTracker';
import History from './components/History';
import StudentManager from './components/StudentManager';
import KioskMode from './components/KioskMode';
import DeviceManager from './components/DeviceManager';
import ChatBot from './components/ChatBot';
import Settings from './components/Settings';
import { THEMES } from './theme';
const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<ViewState>(() => {
    const savedView = localStorage.getItem('face_app_current_view');
    return (savedView as ViewState) || ViewState.LANDING;
  });
  
  const [records, setRecords] = useState<FaceRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceEntry[]>([]);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [stats, setStats] = useState({ students: 0, today_attendance: 0 });
  const [backendStatus, setBackendStatus] = useState<'CONNECTED' | 'DISCONNECTED' | 'ERROR'>('DISCONNECTED');

  const [currentTheme, setCurrentTheme] = useState<keyof typeof THEMES>(() => {
      return (localStorage.getItem('theme') as keyof typeof THEMES) || 'default';
    });

    const handleUpdateUser = (updates: Partial<User>) => {
    setUser(prev => {
      if (!prev) return prev;
      const updatedUser = { ...prev, ...updates };

      // Persist to localStorage (same key used on login)
      localStorage.setItem('face_app_user', JSON.stringify(updatedUser));

      return updatedUser;
    });
  };


  const refreshBackendData = async () => {
    if (!user) return;

    const headers = {
      "Content-Type": "application/json",
      "X-User-Id": user.id,   // 🔑 Include user ID
    };

    try {
      const [studentsRes, attendanceRes, statsRes] = await Promise.all([
        fetch(`${API_BASE}/students`, { headers }),
        fetch(`${API_BASE}/attendance/today`, { headers }),
        fetch(`${API_BASE}/stats`, { headers }),
      ]);

      if (studentsRes.ok) {
        const data = await studentsRes.json();
        setRecords(data);
      }

      if (attendanceRes.ok) {
        const data = await attendanceRes.json();
        setAttendance(data);
      }

      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }


      setBackendStatus('CONNECTED');
    } catch (err) {
      console.error("Backend unreachable:", err);
      setBackendStatus('ERROR');
    }
  };


  useEffect(() => {
    const savedUser = localStorage.getItem('face_app_user');
    if (savedUser) {
      setUser(JSON.parse(savedUser));
    } else {
      const publicViews = [ViewState.LANDING, ViewState.TECHNOLOGY, ViewState.PRIVACY, ViewState.COMPLIANCE, ViewState.AUTH];
      if (!publicViews.includes(view)) {
        setView(ViewState.LANDING);
      }
    }
  }, []);

  useEffect(() => {
    if (user) {
      refreshBackendData();
    }
  }, [user]);

  useEffect(() => {
    const t = THEMES[currentTheme];

    document.documentElement.style.setProperty('--bg-main', t.bgMain);
    document.documentElement.style.setProperty('--card-bg', t.cardBg);
    document.documentElement.style.setProperty('--card-border', t.cardBorder);

    document.documentElement.style.setProperty('--text-primary', t.textPrimary);
    document.documentElement.style.setProperty('--text-heading', t.textHeading);
    document.documentElement.style.setProperty('--text-body', t.textBody);
    document.documentElement.style.setProperty('--text-secondary', t.textSecondary);

    document.documentElement.style.setProperty('--input-bg', t.inputBg);
    document.documentElement.style.setProperty('--input-border', t.inputBorder);

    document.documentElement.style.setProperty('--sidebar-bg', t.cardBg);
    document.documentElement.style.setProperty('--sidebar-border', t.cardBorder);
    document.documentElement.style.setProperty('--sidebar-text', t.textSecondary);
    document.documentElement.style.setProperty('--sidebar-text-active', t.textPrimary);
    document.documentElement.style.setProperty('--sidebar-active-bg', t.textPrimary);

    // 🎨 Sidebar dark-tint per theme
    switch (currentTheme) {
      case 'default':
        // Black / Slate sidebar
        document.documentElement.style.setProperty('--sidebar-bg', '#020617'); // slate-950
        document.documentElement.style.setProperty('--sidebar-border', 'rgba(255,255,255,0.08)');
        document.documentElement.style.setProperty('--sidebar-text', '#94A3B8'); // slate-400
        document.documentElement.style.setProperty('--sidebar-text-active', '#FFFFFF');
        document.documentElement.style.setProperty('--sidebar-active-bg', '#10B981'); // emerald
        break;

      case 'light1':
        // Warm Beige → Brown sidebar
        document.documentElement.style.setProperty('--sidebar-bg', '#3B2F2A'); // deep brown
        document.documentElement.style.setProperty('--sidebar-border', 'rgba(255,255,255,0.10)');
        document.documentElement.style.setProperty('--sidebar-text', '#E7D8CF');
        document.documentElement.style.setProperty('--sidebar-text-active', '#FFFFFF');
        document.documentElement.style.setProperty('--sidebar-active-bg', '#C9B59C');
        break;

      case 'light2':
        // Soft Green → Green sidebar
        document.documentElement.style.setProperty('--sidebar-bg', '#1F3D2B'); // deep green
        document.documentElement.style.setProperty('--sidebar-border', 'rgba(255,255,255,0.10)');
        document.documentElement.style.setProperty('--sidebar-text', '#CFE5D6');
        document.documentElement.style.setProperty('--sidebar-text-active', '#FFFFFF');
        document.documentElement.style.setProperty('--sidebar-active-bg', '#34D399'); // emerald-400
        break;

      case 'dark':
        // Dark mode → Dark sidebar
        document.documentElement.style.setProperty('--sidebar-bg', '#020617');
        document.documentElement.style.setProperty('--sidebar-border', 'rgba(255,255,255,0.08)');
        document.documentElement.style.setProperty('--sidebar-text', '#CBD5E1');
        document.documentElement.style.setProperty('--sidebar-text-active', '#FFFFFF');
        document.documentElement.style.setProperty('--sidebar-active-bg', '#10B981');
        break;

      default:
        break;
    }
    

    localStorage.setItem('theme', currentTheme);
  }, [currentTheme]);




  // Prevent kiosk view from persisting across reloads/sessions
  useEffect(() => {
    if (user && view === ViewState.KIOSK) {
      setView(ViewState.DASHBOARD);
    }
  }, [user]);

  // Only save views that are NOT kiosk mode
  useEffect(() => {
    if (view !== ViewState.KIOSK) {
      localStorage.setItem('face_app_current_view', view);
    }
  }, [view]);

  const onAuthSuccess = (userData: User) => {
    setUser(userData);
    localStorage.setItem('face_app_user', JSON.stringify(userData));
    setView(ViewState.DASHBOARD);
    refreshBackendData();
  };

  const handleLogout = () => {
    localStorage.removeItem('face_app_user');
    localStorage.removeItem('face_app_current_view');
    setUser(null);
    setView(ViewState.LANDING);
  };

  const handleKioskExit = () => {
    setView(ViewState.DASHBOARD);
    refreshBackendData();
  };

  const handleMarkAttendance = (entry: AttendanceEntry) => {
    setAttendance(prev => {
      if (prev.some(e => e.id === entry.id)) return prev;
      return [...prev, entry];
    });
  };

  const renderContent = () => {
    if (!user) return null;
    switch (view) {
      case ViewState.DASHBOARD:
        return <Dashboard 
          records={records} 
          attendance={attendance} 
          devices={devices} 
          onNavigate={setView} 
        />;
      case ViewState.REGISTER:
        return <RegisterFace onComplete={() => {
          refreshBackendData();
          setView(ViewState.STUDENTS);
        }} onCancel={() => setView(ViewState.DASHBOARD)} />;
      case ViewState.ATTENDANCE:
        return <AttendanceTracker 
          records={records} 
          onMarkAttendance={() => refreshBackendData()} 
          onClose={() => setView(ViewState.DASHBOARD)} 
        />;
      case ViewState.HISTORY:
        return <History attendance={attendance} records={records} />;
      case ViewState.STUDENTS:
        return user ? (
          <StudentManager 
            records={records}
            userId={user.id}
            onDelete={async (id) => {
              setRecords(prev => prev.filter(r => r.id !== id));
            }}
            onBulkAdd={() => refreshBackendData()}
          />
        ) : null;
      case ViewState.DEVICES:
        return <DeviceManager devices={devices} setDevices={setDevices} />;
      case ViewState.PROFILE:
        // return <Settings 
        //   user={user!} 
        //   records={records}
        //   attendance={attendance}
        //   devices={devices}
        //   onUpdateUser={(updates) => setUser(prev => prev ? { ...prev, ...updates } : null)}
        //   onLogout={handleLogout} 
        // />;
        return <Settings
            user={user}
            records={records}
            devices={devices}
            theme={currentTheme}
            setTheme={setCurrentTheme}
            onUpdateUser={handleUpdateUser}
            onLogout={handleLogout}
          />;
      case ViewState.KIOSK:
        return null; // Kiosk is rendered as full-screen overlay below
      default:
        return <Dashboard records={records} attendance={attendance} devices={devices} onNavigate={setView} />;
    }
  };

  const isPublicView = [ViewState.LANDING, ViewState.TECHNOLOGY, ViewState.PRIVACY, ViewState.COMPLIANCE, ViewState.AUTH].includes(view);

  if (!user && isPublicView) {
    if (view === ViewState.LANDING) return <Landing onLogin={() => setView(ViewState.AUTH)} onNavigate={setView} />;
    if (view === ViewState.TECHNOLOGY) return <Technology onLogin={() => setView(ViewState.AUTH)} onNavigate={setView} />;
    if (view === ViewState.PRIVACY) return <Privacy onLogin={() => setView(ViewState.AUTH)} onNavigate={setView} />;
    if (view === ViewState.COMPLIANCE) return <Compliance onLogin={() => setView(ViewState.AUTH)} onNavigate={setView} />;
    if (view === ViewState.AUTH) return <Auth onAuthSuccess={onAuthSuccess} onBack={() => setView(ViewState.LANDING)} />;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 relative">
      {user && <Sidebar user={user} currentView={view} setView={setView} onLogout={handleLogout} />}
      <main className="flex-1 overflow-y-auto p-2 md:p-4 lg:p-6 relative">
        <div className="max-w-7xl mx-auto py-4 relative z-10">
          {backendStatus === 'ERROR' && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-2xl flex items-center justify-between">
              <div className="flex items-center gap-3">
                <i className="fas fa-triangle-exclamation text-red-600"></i>
                <span className="text-xs font-black text-red-900 uppercase tracking-widest">Neural Link Offline (Localhost:8000)</span>
              </div>
              <button onClick={refreshBackendData} className="text-[10px] font-black uppercase text-red-600 hover:underline">Retry Connection</button>
            </div>
          )}
          {user && renderContent()}
        </div>
      </main>
      {user && <ChatBot records={records} attendance={attendance} devices={devices} />}

      {/* Full-screen Kiosk Overlay - only appears when Launch button is clicked */}
      {view === ViewState.KIOSK && user && (
        <KioskMode
          records={records}
          onMarkAttendance={handleMarkAttendance}
          onExit={handleKioskExit}
          deviceName="VisageTrack Kiosk"
          deviceId="kiosk-001"
        />
      )}
    </div>
  );
};

export default App;