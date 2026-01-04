
import React, { useMemo } from 'react';
import { ViewState, FaceRecord, AttendanceEntry, CameraDevice } from '../types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { useState, useEffect } from 'react';
interface DashboardProps {
  records: FaceRecord[];
  attendance: AttendanceEntry[];
  devices: CameraDevice[];
  onNavigate: (view: ViewState) => void;
}


const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  const [records, setRecords] = useState<FaceRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceEntry[]>([]);
  const [devices, setDevices] = useState<CameraDevice[]>([]);

  const today = new Date().setHours(0,0,0,0);
  const todayAttendance = attendance.filter(a => a.timestamp >= today);
  const last7Days = attendance.filter(a => {
    const d = new Date(a.timestamp);
    return Date.now() - d.getTime() <= 7 * 24 * 60 * 60 * 1000;
  });
  useEffect(() => {
    const userId = localStorage.getItem("userId");
    if (!userId) return;

    const fetchData = async () => {
      try {
        const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
        const [studentsRes, attendanceRes, devicesRes] = await Promise.all([
          fetch(`${API_BASE}/students`, { headers: { "X-User-Id": userId } }),
          fetch(`${API_BASE}/attendance`, { headers: { "X-User-Id": userId } }),
          fetch(`${API_BASE}/devices`, { headers: { "X-User-Id": userId } }),
        ]);
        setRecords(await studentsRes.json());
        setAttendance(await attendanceRes.json());
        
        // Add default virtual devices
        const fetchedDevices = await devicesRes.json();
        const devicesArray = Array.isArray(fetchedDevices) ? fetchedDevices : [];
        
        const hasKiosk = devicesArray.some((d: any) => d.id === 'KIOSK_MODE');
        const hasActiveScan = devicesArray.some((d: any) => d.id === 'ACTIVE_SCAN');
        
        const defaultDevices: CameraDevice[] = [];
        
        if (!hasKiosk) {
          defaultDevices.push({
            id: 'KIOSK_MODE',
            name: 'Kiosk Mode',
            location: 'Virtual Device',
            type: 'USB',
            role: 'ENTRY_GATE',
            mode: 'ATTENDANCE',
            status: 'ONLINE',
            isKioskDefault: true,
            lastUsed: Date.now()
          });
        }
        
        if (!hasActiveScan) {
          defaultDevices.push({
            id: 'ACTIVE_SCAN',
            name: 'Active Scan',
            location: 'Virtual Device',
            type: 'USB',
            role: 'CLASSROOM',
            mode: 'ATTENDANCE',
            status: 'ONLINE',
            isKioskDefault: false,
            lastUsed: Date.now()
          });
        }
        
        setDevices([...defaultDevices, ...devicesArray]);
      } catch (err) {
        // On error, set default devices
        setDevices([
          {
            id: 'KIOSK_MODE',
            name: 'Kiosk Mode',
            location: 'Virtual Device',
            type: 'USB',
            role: 'ENTRY_GATE',
            mode: 'ATTENDANCE',
            status: 'ONLINE',
            isKioskDefault: true,
            lastUsed: Date.now()
          },
          {
            id: 'ACTIVE_SCAN',
            name: 'Active Scan',
            location: 'Virtual Device',
            type: 'USB',
            role: 'CLASSROOM',
            mode: 'ATTENDANCE',
            status: 'ONLINE',
            isKioskDefault: false,
            lastUsed: Date.now()
          }
        ]);
      }
    };

    fetchData();
  }, []);
  
  // Fix: Added isActive property to avoid type issues when comparing mixed string/number values
  const stats = [
    { label: 'Total Identities', value: records.length, isActive: records.length > 0, icon: 'fa-users-viewfinder' },
    { label: "Session Volume", value: todayAttendance.length, isActive: todayAttendance.length > 0, icon: 'fa-clipboard-check' },
    { 
      label: 'Avg Match Confidence (7 Days)',
      value: last7Days.length > 0
        ? `${(last7Days.reduce((acc, cur) => acc + cur.confidence, 0) / last7Days.length * 100).toFixed(1)}%`
        : '0%',
      isActive: last7Days.length > 0,
      icon: 'fa-bullseye'
    },
    { label: 'Active Nodes', value: devices.filter(d => d.status === 'ONLINE').length, isActive: devices.some(d => d.status === 'ONLINE'), icon: 'fa-network-wired' },
  ];

  const chartData = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date();
      day.setDate(day.getDate() - i);
      day.setHours(0, 0, 0, 0);

      // 1️⃣ Filter attendance for this specific day
      const dayEntries = attendance.filter(a => {
        const ad = new Date(a.timestamp);
        return (
          ad.getFullYear() === day.getFullYear() &&
          ad.getMonth() === day.getMonth() &&
          ad.getDate() === day.getDate()
        );
      });

      // 2️⃣ Deduplicate per student *within that day*
      const seen = new Map<string, AttendanceEntry>();
      for (const entry of dayEntries) {
        if (!seen.has(entry.studentId)) {
          seen.set(entry.studentId, entry);
        }
      }

      return {
        name: day.toLocaleDateString('en-US', { weekday: 'short' }),
        count: seen.size
      };
    }).reverse();
  }, [attendance]);
  // Logic for peak activity hours (Real Data Calculation)
  const peakData = useMemo(() => {
    const hours = Array.from({ length: 12 }, (_, i) => ({ hour: `${(i + 8).toString().padStart(2, '0')}:00`, count: 0 }));
    attendance.forEach(a => {
      const h = new Date(a.timestamp).getHours();
      const target = hours.find(o => parseInt(o.hour.split(':')[0]) === h);
      if (target) target.count++;
    });
    return hours;
  }, [attendance]);

  // Logic for device load distribution
  const deviceData = useMemo(() => {
    if (devices.length === 0) return [];

    return devices
      .map(d => {
        const count = attendance.filter(
          a => a.deviceId === d.id || a.deviceId === d.name
        ).length;

        return {
          name: d.name,
          value: count
        };
      })
      .filter(d => d.value > 0);
  }, [attendance, devices]);


  const COLORS = ['#0f172a', '#10b981', '#64748b', '#334155', '#94a3b8'];

  const EmptyChart = ({ message }: { message: string }) => (
    <div className="h-full w-full flex flex-col items-center justify-center bg-slate-50/50 rounded-3xl border border-dashed border-slate-200">
      <i className="fas fa-chart-line text-slate-200 text-3xl mb-4"></i>
      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{message}</p>
    </div>
  );

  return (
    // <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
    <div
        className="animate-in fade-in slide-in-from-bottom-2 duration-500"
        style={{ backgroundColor: 'var(--bg-main)' }}
      >

      <header className="mb-14 flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div className="mb-6">
          <h1 className="flex items-center gap-3 text-4xl font-black uppercase tracking-tighter text-slate-950">
            <i className="fas fa-chart-pie text-4xl opacity-80"></i>
            <span>Institutional Intelligence</span>
          </h1>

          <p className="text-slate-900 font-bold uppercase tracking-widest text-xs">
            Biometric Environment Active.
          </p>
        </div>

        <div className="flex gap-4 w-full md:w-auto">
            <button 
              onClick={() => onNavigate(ViewState.KIOSK)}
              className="flex-1 md:flex-none px-6 py-4 bg-slate-950 text-white rounded-2xl text-[12px] font-black uppercase tracking-widest shadow-xl hover:scale-105 transition-all flex items-center justify-center gap-3"
            >
                <i className="fas fa-expand"></i>
                Launch Kiosk
            </button>
        </div>
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-8 mb-14">
        {stats.map((stat, i) => (
          <div key={i} className="dashboard-card bg-white p-6 md:p-8 rounded-[2rem] md:rounded-[2.5rem] border border-slate-200 shadow-sm transition-all hover:border-slate-950 group">
            <div className="flex items-center justify-between mb-6 md:mb-8">
              <div className="w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl bg-slate-100 flex items-center justify-center border border-slate-300 group-hover:bg-slate-950 transition-colors">
                <i className={`fas ${stat.icon} text-slate-950 group-hover:text-white`}></i>
              </div>
              {/* Fix: Using isActive boolean instead of comparing mixed types stat.value > 0 */}
              <div className={`w-2 h-2 rounded-full ${stat.isActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`}></div>
            </div>
            <p className="text-2xl md:text-3xl font-black text-slate-950 mb-1">{stat.value}</p>
            <p className="text-xs text-slate-900 font-black uppercase tracking-widest">{stat.label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 md:gap-10">
        
        {/* Main Volume Chart */}
        <div className="lg:col-span-2 space-y-8 md:space-y-10">
          <div className="dashboard-card bg-white p-8 md:p-10 rounded-[2.5rem] md:rounded-[3rem] border border-slate-200 shadow-sm">
            <div className="flex justify-between items-center mb-12">
              <h3 className="text-xl font-black text-slate-950 uppercase tracking-tighter">
                Verification Trends (Last 7 Days)
              </h3>
            </div>
            <div className="h-[300px] w-full">
              {attendance.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" vertical={false} opacity={0.6} />
                    <XAxis dataKey="name" stroke="#0f172a" fontSize={11} fontWeight={900} tickLine={false} axisLine={false} dy={10} />
                    <YAxis stroke="#0f172a" fontSize={11} fontWeight={900} tickLine={false} axisLine={false} dx={-10} />
                    <Tooltip 
                      cursor={{fill: 'rgba(0,0,0,0.03)'}} 
                      contentStyle={{ borderRadius: '24px', border: '2px solid #0f172a', background: '#ffffff', color: '#0f172a' }} 
                      itemStyle={{color: '#0f172a', fontWeight: '900', textTransform: 'uppercase', fontSize: '10px'}} 
                    />
                    <Bar dataKey="count" fill="#0f172a" radius={[12, 12, 0, 0]} barSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <EmptyChart message="Waiting for verification logs" />}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
             <div className="dashboard-card bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm">
                <h4 className="text-sm font-black text-slate-950 uppercase tracking-tighter mb-8">Peak Activity Hours</h4>
                <div className="h-[180px] w-full">
                  {attendance.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={peakData}>
                        <Bar dataKey="count" fill="#10b981" radius={[4, 4, 0, 0]} />
                        <XAxis dataKey="hour" stroke="#0f172a" fontSize={10} fontWeight={900} tickLine={false} axisLine={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : <EmptyChart message="Aggregate data pending" />}
                </div>
             </div>

             <div className="dashboard-card bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm">
                <h4 className="text-xs font-black text-slate-950 uppercase tracking-[0.4em] mb-8">System Health</h4>
                <div className="space-y-6">
                   <div className="flex justify-between items-center">
                      <span className="text-xs font-black uppercase tracking-widest text-slate-900">Database Engine</span>
                      <span className="text-xs font-black text-emerald-700 uppercase tracking-widest">Active</span>
                   </div>
                   <div className="flex justify-between items-center">
                      <span className="text-xs font-black uppercase tracking-widest text-slate-900">ML Face Core</span>
                      <span className="text-xs font-black text-emerald-700 uppercase tracking-widest">Warmed</span>
                   </div>
                   <div className="flex justify-between items-center">
                      <span className="text-xs font-black uppercase tracking-widest text-slate-900">Registered Nodes</span>
                      <span className="text-xs font-black text-slate-950 uppercase tracking-widest">{devices.length}</span>
                   </div>
                   <div className="pt-4 mt-4 border-t border-slate-200 flex items-center gap-3">
                      <div className={`w-2.5 h-2.5 rounded-full shadow-sm ${devices.some(d => d.status === 'ONLINE') ? 'bg-emerald-500' : 'bg-slate-300'}`}></div>
                      <span className="text-xs font-black text-slate-900 uppercase tracking-widest">
                        {devices.some(d => d.status === 'ONLINE') ? 'Network live' : 'All nodes offline'}
                      </span>
                   </div>
                </div>
             </div>
          </div>
        </div>

        <div className="space-y-8 md:space-y-10">
          <div className="dashboard-card bg-white p-10 rounded-[3rem] border border-slate-200 shadow-sm flex flex-col items-center">
            <h3 className="text-xl font-black text-slate-950 uppercase tracking-tighter mb-12 self-start">Device Load</h3>
            <div className="h-[250px] w-full">
              {deviceData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={deviceData} innerRadius={70} outerRadius={90} paddingAngle={8} dataKey="value">
                      {deviceData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ borderRadius: '16px', background: '#ffffff', border: '2px solid #0f172a', fontWeight: 'bold' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : <EmptyChart message="Verification distribution pending" />}
            </div>
            <div className="w-full space-y-4 mt-6">
              {deviceData.length > 0 ? deviceData.map((d, i) => (
                <div key={i} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-3 h-3 rounded-full" style={{backgroundColor: COLORS[i % COLORS.length]}}></div>
                    <span className="text-xs font-black uppercase tracking-widest text-slate-900">{d.name}</span>
                  </div>
                  <span className="text-xs font-black text-slate-950">{d.value} logs</span>
                </div>
              )) : (
                <div className="text-center py-4">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">No device activity recorded yet.</p>
                </div>
              )}
            </div>
          </div>

          <div className="dashboard-card bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm">
             <h3 className="text-xl font-black text-slate-950 uppercase tracking-tighter mb-6">Security Broadcast</h3>
             {attendance.length === 0 ? (
               <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">No recent broadcast messages.</p>
               </div>
             ) : (
                <div className="space-y-4">
                  <div className="p-5 bg-slate-50 rounded-2xl border border-slate-300 shadow-sm">
                    <p className="text-sm font-bold text-slate-950 leading-relaxed mb-2">Latest verification: {attendance[0].personName}</p>
                    <span className="text-xs font-black text-slate-900 uppercase tracking-widest">{new Date(attendance[0].timestamp).toLocaleTimeString()}</span>
                  </div>
                </div>
             )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
