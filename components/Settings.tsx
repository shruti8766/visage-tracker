import React, { useState, useEffect } from 'react';
import { User, FaceRecord, AttendanceEntry, CameraDevice } from '../types';
import { useMemo } from 'react';
import { THEMES } from '../theme';
// interface SettingsProps {
//   user: User;
//   records: FaceRecord[];
//   devices: CameraDevice[];
//   theme: 'light' | 'dark';
//   setTheme: (theme: 'light' | 'dark') => void;
//   onUpdateUser: (updates: Partial<User>) => void;
//   onLogout: () => void;
// }
interface SettingsProps {
  user: User;
  records: FaceRecord[];
  devices: CameraDevice[];
  theme: keyof typeof THEMES;
  setTheme: (theme: keyof typeof THEMES) => void;
  onUpdateUser: (updates: Partial<User>) => void;
  onLogout: () => void;
}

const Settings: React.FC<SettingsProps> = ({
  user,
  records,
  devices,
  theme,
  setTheme,
  onUpdateUser,
  onLogout,
}) => {
  if (!user) {
    return (
      <div className="p-20 text-center text-xs font-black uppercase tracking-widest text-slate-600">
        Loading settings…
      </div>
    );
  }

  const [attendance, setAttendance] = useState<AttendanceEntry[]>([]);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editForm, setEditForm] = useState({
    name: user.name,
    email: user.email,
    password: '',
    confirmPassword: '',
  });

  const onlineDevices = devices.filter((d) => d.status === 'ONLINE').length;
  const isAuditActive = attendance.length > 0;
  const sessionDurationMinutes = Math.floor((Date.now() - user.sessionStartedAt) / 60000);

  const getPermissions = () => {
    const base = [
      { name: 'Intelligence Read-Access', enabled: true },
      { name: 'Audit Trail Export', enabled: true },
    ];
    if (user.role === 'ADMIN') {
      return [
        ...base,
        { name: 'Identity Ingestion', enabled: true },
        { name: 'Metadata Mutation', enabled: true },
        { name: 'Hardware Provisioning', enabled: true },
        { name: 'Biometric Vector Debugging', enabled: true },
      ];
    }
    return base;
  };

  const activePermissions = getPermissions();

  const recentLogs = [...attendance]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 5);

  const isOAuth = user.authProvider !== 'LOCAL';

  const handleExportManifest = () => {
    if (attendance.length === 0) return;

    const manifest = {
      exportDate: new Date().toISOString(),
      userId: user.id,
      userEmail: user.email,
      totalEntries: attendance.length,
      auditLog: attendance.map((entry) => ({
        id: entry.id,
        studentId: entry.studentId,
        personName: entry.personName,
        confidence: entry.confidence,
        timestamp: entry.timestamp,
        deviceId: entry.deviceId,
      })),
    };

    const dataStr = JSON.stringify(manifest, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `visage-track-audit-manifest-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (!user?.id) return;

    const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
    fetch(`${API_BASE}/attendance`, {
      headers: {
        'X-User-Id': user.id,
      },
    })
      .then((res) => {
        if (!res.ok) throw new Error('Unauthorized');
        return res.json();
      })
      .then((data) => setAttendance(Array.isArray(data) ? data : []))
      .catch(() => setAttendance([]));
  }, [user?.id]);

  const openEditMode = () => {
    setEditForm({
      name: user.name || '',
      email: user.email || '',
      password: '',
      confirmPassword: '',
    });
    setIsEditingProfile(true);
  };

  // === NEW: Unique recent verifications (latest per student, up to 5 most recent) ===
  const recentUniqueLogs = useMemo(() => {
    const seen = new Map<string, AttendanceEntry>();

    // attendance is sorted DESC by timestamp from backend
    for (const entry of attendance) {
      if (!seen.has(entry.studentId)) {
        seen.set(entry.studentId, entry);
      }
    }

    // Array.from preserves insertion order → most recent unique first
    return Array.from(seen.values()).slice(0, 5);
  }, [attendance]);
  // === END NEW ===

  return (
    <div className="animate-in fade-in slide-in-from-bottom-2 duration-500"
    style={{ backgroundColor: 'var(--bg-main)' }}>
      <header className="mb-14 flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div>
          <h1 className="flex items-center gap-3 text-4xl font-black text-slate-950 dark:text-slate-950 mb-3 uppercase tracking-tighter">
            <i className="fas fa-shield-halved text-4xl opacity-80"></i>
            <span>Control & Accountability</span>
          </h1>

          <p className="text-slate-900 dark:text-slate-400 font-bold uppercase tracking-widest text-xs">
            Administrative Governance Node Active
          </p>
        </div>
        <div className="flex gap-3">
          <div
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest border shadow-sm ${
              isAuditActive
                ? 'bg-white border-emerald-400 text-emerald-700'
                : 'bg-white border-slate-300 text-slate-700'
            }`}
          >
            Audit: {isAuditActive ? 'Operational' : 'Idle'}
          </div>
          <div className="px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest bg-white border border-slate-300 text-slate-950 shadow-sm">
            Tier: {user.role}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
        <div className="lg:col-span-1 space-y-10">
          <div className="settings-card bg-white dark:bg-slate-900 p-10 rounded-[3rem] border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden">
            {!isEditingProfile ? (
              <>
                <div className="flex items-center gap-6 mb-10">
                  <div className="relative">
                    <img
                      src={user.avatar}
                      className="w-20 h-20 rounded-[1.5rem] grayscale border border-slate-300 dark:border-slate-700 object-cover shadow-lg"
                      alt="Avatar"
                    />
                    <div className="absolute -bottom-2 -right-2 w-7 h-7 bg-emerald-500 rounded-lg border-4 border-white dark:border-slate-900 flex items-center justify-center">
                      <i className="fas fa-check text-[10px] text-white"></i>
                    </div>
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-slate-950 dark:text-slate-950 uppercase tracking-tighter">
                      {user.name}
                    </h3>
                    <p className="text-xs font-black text-slate-900 dark:text-slate-400 uppercase tracking-widest">
                      {user.authProvider} Authenticated
                    </p>
                  </div>
                </div>
                <div className="space-y-6 pt-6 border-t border-slate-200">
                  <div>
                    <label className="text-xs font-black text-slate-700 uppercase tracking-widest block mb-1">
                      Institutional Email
                    </label>
                    <p className="text-base font-bold text-slate-950">{user.email}</p>
                  </div>
                  <button
                    onClick={openEditMode}
                    className="w-full py-4 bg-white hover:bg-white border border-slate-300 rounded-2xl text-xs font-black uppercase tracking-widest text-slate-950 transition-all shadow-sm"
                  >
                    <i className="fas fa-user-gear mr-2 text-emerald-600"></i>
                    Account Security
                  </button>
                </div>
              </>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();

                  if (!isOAuth && editForm.password && editForm.password !== editForm.confirmPassword) {
                    alert("Password confirmation mismatch.");
                    return;
                  }

                  // Send normalized values to backend
                  const body: any = {
                    name: editForm.name.toUpperCase(),
                  };

                  if (!isOAuth) {
                    body.email = editForm.email.toLowerCase();
                    if (editForm.password) {
                      body.password = editForm.password;
                    }
                  }

                  try {
                    const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
                    const res = await fetch(`${API_BASE}/user`, {
                      method: "PUT",
                      headers: {
                        "Content-Type": "application/json",
                        "X-User-Id": user.id,
                      },
                      body: JSON.stringify(body),
                    });

                    // Parse response safely
                    let data: any = {};
                    try {
                      data = await res.json();
                    } catch {
                      // Ignore if not JSON
                    }

                    if (!res.ok) {
                      alert(`Update failed: ${data.detail || data.message || res.statusText}`);
                      return;
                    }

                    const updatedName = editForm.name.toUpperCase();
                    const updatedEmail = isOAuth ? user.email : editForm.email.toLowerCase();

                    // Immediate UI update via parent
                    onUpdateUser({
                      name: updatedName,
                      email: updatedEmail,
                    });

                    // === PERSIST TO localStorage (robust – finds any stored user by id) ===
                    let persisted = false;
                    for (let i = 0; i < localStorage.length; i++) {
                      const key = localStorage.key(i);
                      if (!key) continue;
                      const raw = localStorage.getItem(key);
                      if (!raw) continue;
                      try {
                        const parsed = JSON.parse(raw);
                        if (parsed && parsed.id === user.id) {
                          parsed.name = updatedName;
                          if (!isOAuth) {
                            parsed.email = updatedEmail;
                          }
                          localStorage.setItem(key, JSON.stringify(parsed));
                          persisted = true;
                        }
                      } catch (e) {
                        // Ignore non-JSON entries
                      }
                    }
                    if (!persisted) {
                      console.warn("No matching user found in localStorage – changes may not persist on reload");
                    }
                    // === END PERSIST FIX ===

                    // === SUCCESS MESSAGE ===
                    if (data.status === "no_changes") {
                      alert("No changes were made.");
                    } else {
                      let message = "Profile updated successfully!";

                      // Prioritize specific messages
                      if (editForm.password) {
                        message = "Password updated successfully!";
                      } else if (!isOAuth && editForm.email.toLowerCase() !== user.email.toLowerCase()) {
                        message = "Email updated successfully!";
                      } else if (editForm.name.toUpperCase() !== user.name.toUpperCase()) {
                        message = "Display name updated successfully!";
                      }

                      alert(message);
                    }
                    // === END SUCCESS MESSAGE ===

                    // Clear password fields
                    setEditForm((prev) => ({
                      ...prev,
                      password: "",
                      confirmPassword: "",
                    }));

                    setIsEditingProfile(false);
                  } catch (err) {
                    alert("Network error during update.");
                  }
                }}
                className="animate-in fade-in duration-300"
              >
                <div className="flex justify-between items-center mb-10">
                  <h3 className="text-xl font-black text-slate-950 dark:text-slate-950 uppercase tracking-tighter">
                    Edit Account
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsEditingProfile(false)}
                    className="text-slate-600 hover:text-slate-950 dark:hover:text-white"
                  >
                    <i className="fas fa-times"></i>
                  </button>
                </div>
                <div className="space-y-6">
                  <div>
                    <label className="text-xs font-black text-slate-900 dark:text-slate-500 uppercase tracking-widest block mb-2">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value.toUpperCase() })}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-950 dark:text-slate-950 focus:outline-none focus:border-emerald-600 shadow-sm uppercase"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-black text-slate-900 dark:text-slate-500 uppercase tracking-widest block mb-2">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={editForm.email}
                      readOnly={isOAuth}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value.toLowerCase() })}
                      className={`w-full border rounded-xl px-4 py-3 text-sm font-bold text-slate-950 dark:text-slate-950 focus:outline-none shadow-sm ${
                        isOAuth
                          ? 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 cursor-not-allowed text-slate-700'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 focus:border-emerald-600'
                      }`}
                      required
                    />
                  </div>
                  {!isOAuth && (
                    <>
                      <div>
                        <label className="text-xs font-black text-slate-900 dark:text-slate-500 uppercase tracking-widest block mb-2">
                          New Password (optional)
                        </label>
                        <input
                          type="password"
                          value={editForm.password}
                          onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                          placeholder="Leave blank to keep current password"
                          className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-950 dark:text-slate-950 focus:outline-none focus:border-emerald-600 shadow-sm"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-black text-slate-900 dark:text-slate-500 uppercase tracking-widest block mb-2">
                          Confirm New Password
                        </label>
                        <input
                          type="password"
                          value={editForm.confirmPassword}
                          onChange={(e) => setEditForm({ ...editForm, confirmPassword: e.target.value })}
                          placeholder="Re-type new password"
                          className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold text-slate-950 dark:text-slate-950 focus:outline-none focus:border-emerald-600 shadow-sm"
                        />
                      </div>
                    </>
                  )}
                  <button
                    type="submit"
                    className="w-full py-4 bg-slate-950 dark:bg-slate-200 text-white dark:text-slate-950 rounded-2xl text-xs font-black uppercase tracking-widest shadow-xl"
                  >
                    Commit Updates
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Rest of the component remains unchanged */}
          <div className="settings-card bg-white dark:bg-slate-900 p-10 rounded-[3rem] border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="text-xs font-black text-slate-950 dark:text-slate-950 uppercase tracking-[0.4em] mb-10">
              Assigned Privileges
            </h3>
            <div className="flex flex-wrap gap-3">
              {activePermissions.map((perm, i) => (
                <span
                  key={i}
                  className={`px-3 py-1.5 rounded-lg border text-[10px] font-black uppercase tracking-widest shadow-sm ${
                    perm.enabled
                      ? 'bg-slate-100 dark:bg-slate-200 border-slate-400 dark:border-slate-300 text-slate-950 dark:text-slate-950'
                      : 'bg-red-50 text-red-800 opacity-40'
                  }`}
                >
                  {perm.name}
                </span>
              ))}
            </div>
          </div>

          <div className="settings-card bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="text-xl font-black text-slate-950 dark:text-slate-950 uppercase tracking-tighter mb-6">
              Session Trace
            </h3>
            <div className="space-y-4">
              <div className="flex justify-between">
                <span className="text-xs font-black text-slate-900 uppercase tracking-widest">
                  Initialized At
                </span>
                <span className="text-xs font-black text-slate-950 dark:text-slate-950 uppercase">
                  {new Date(user.sessionStartedAt).toLocaleTimeString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-xs font-black text-slate-900 uppercase tracking-widest">
                  Uptime
                </span>
                <span className="text-xs font-black text-slate-950 dark:text-slate-950 uppercase">
                  {sessionDurationMinutes}m Active
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
            <div className="settings-card bg-white dark:bg-slate-900 p-10 rounded-[3rem] border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-xl font-black text-slate-950 dark:text-slate-950 uppercase tracking-tighter mb-10">
                Visual Protocol
              </h3>
              <div className="space-y-6">
                <div className="space-y-4">
                  <label className="text-xs font-black text-slate-900 uppercase tracking-widest">
                    System Interface Theme
                  </label>

                  <div className="grid grid-cols-2 gap-4">
                    {[
                      { key: 'default', label: 'Default' },
                      { key: 'light1', label: 'Warm Beige' },
                    ].map(({ key, label }) => (
                      <button
                        key={key}
                        onClick={() => setTheme(key as keyof typeof THEMES)}
                        className={`py-4 rounded-2xl text-[10px] font-black uppercase tracking-[0.25em] border transition-all shadow-sm
                          ${
                            theme === key
                              ? 'bg-slate-950 text-white border-slate-950 shadow-xl scale-[1.03]'
                              : 'bg-white text-slate-800 border-slate-300 hover:border-slate-400'
                          }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="settings-card bg-white dark:bg-slate-900 p-10 rounded-[3rem] border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="text-xl font-black text-slate-950 dark:text-slate-950 uppercase tracking-tighter mb-10">
                System Flags
              </h3>
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-900 dark:text-slate-500 uppercase tracking-widest">
                    Neural Engine
                  </span>
                  <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 uppercase tracking-widest">
                    Running
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-900 dark:text-slate-500 uppercase tracking-widest">
                    Audit System
                  </span>
                  <span
                    className={`text-xs font-black uppercase tracking-widest ${
                      isAuditActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-950'
                    }`}
                  >
                    {isAuditActive ? 'Active Logging' : 'Inactive'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-900 dark:text-slate-500 uppercase tracking-widest">
                    Threshold
                  </span>
                  <span className="text-xs font-black text-slate-950 uppercase bg-white px-3 py-1.5 rounded-lg border border-slate-300 shadow-sm">
                    85% (Fixed)
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="settings-card bg-white p-10 rounded-[3.5rem] border border-slate-200 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between mb-10">
            <h3 className="text-xl font-black text-slate-950 uppercase tracking-tighter">
              Event Traceability
            </h3>
            <span className="text-xs font-black text-slate-700 uppercase tracking-widest">
              Recent Unique Verifications
            </span>
          </div>
          <div className="space-y-4">
            {attendance.length === 0 ? (
              <div className="py-12 text-center text-xs font-black text-slate-700 uppercase tracking-widest border-2 border-dashed border-slate-300 rounded-3xl">
                No biometric verification activity recorded.
              </div>
            ) : (
              recentUniqueLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between p-6 rounded-3xl bg-white border border-slate-300 hover:border-slate-400 transition-all group shadow-sm"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center border border-slate-300 text-slate-950 group-hover:text-emerald-600 transition-colors shadow-sm">
                      <i className="fas fa-fingerprint text-xs"></i>
                    </div>
                    <div>
                      <p className="text-[12px] font-black text-slate-950 uppercase tracking-tighter">
                        ID: {entry.personName}
                      </p>
                      <p className="text-xs font-black text-slate-700 uppercase tracking-widest">
                        {new Date(entry.timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-white border border-slate-300 text-slate-950 text-xs font-black uppercase tracking-widest shadow-sm">
                    {(entry.confidence * 100).toFixed(1)}% Match
                  </span>
                </div>
              ))
            )}
          </div>
          <button
            onClick={handleExportManifest}
            disabled={!isAuditActive}
            className="w-full mt-8 py-4 border-2 border-dashed border-slate-300 hover:border-slate-400 text-xs font-black uppercase tracking-[0.3em] text-slate-700 hover:text-slate-950 disabled:opacity-30 disabled:cursor-not-allowed transition-all rounded-2xl"
          >
            Generate Traceability Manifest (JSON)
          </button>
        </div>

          <div className="settings-card bg-slate-50 dark:bg-slate-900/40 p-10 rounded-[3rem] border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row justify-between items-center gap-8 shadow-sm">
            <div className="space-y-4 text-center md:text-left">
              <p className="text-xs font-black text-slate-950 dark:text-slate-950 uppercase tracking-tighter">
                Infrastructure Overview
              </p>
              <div className="flex flex-wrap gap-6 justify-center md:justify-start">
                <div className="flex items-center gap-2">
                  <span className="text-xl font-black text-slate-950 dark:text-slate-950">
                    {onlineDevices} / {devices.length}
                  </span>
                  <span className="text-xs font-black text-slate-900 uppercase tracking-widest">
                    Nodes Online
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-black text-slate-950 dark:text-slate-950">
                    {records.length}
                  </span>
                  <span className="text-xs font-black text-slate-900 uppercase tracking-widest">
                    Profiles
                  </span>
                </div>
              </div>
            </div>
            <button
              onClick={onLogout}
              className="px-8 py-4 bg-white dark:bg-slate-800 border border-red-300 dark:border-red-900/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/10 transition-all rounded-2xl text-xs font-black uppercase tracking-[0.2em] shadow-sm flex items-center gap-3"
            >
              <i className="fas fa-power-off"></i>
              Terminate Node Access
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;
