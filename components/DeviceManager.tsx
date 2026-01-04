import React, { useEffect, useState } from 'react';
import { CameraDevice, DeviceRole, DeviceMode } from '../types';

interface DeviceManagerProps {}

const DeviceManager: React.FC<DeviceManagerProps> = () => {

  // ✅ HOOKS MUST BE HERE
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);

  const [newDevice, setNewDevice] = useState({
    name: '',
    type: 'USB' as const,
    location: '',
    role: 'CLASSROOM' as DeviceRole,
    mode: 'ATTENDANCE' as DeviceMode
  });

  // ✅ FETCH DEVICES (REAL BACKEND DATA)
  useEffect(() => {
    const userId = localStorage.getItem("userId");
    if (!userId) return;

    const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
    fetch(`${API_BASE}/devices`, {
      headers: {
        "X-User-Id": userId
      }
    })
      .then(res => res.ok ? res.json() : [])
      .then(data => {
        const fetchedDevices = Array.isArray(data) ? data : [];
        
        // Add default virtual devices if they don't exist
        const hasKiosk = fetchedDevices.some(d => d.id === 'KIOSK_MODE');
        const hasActiveScan = fetchedDevices.some(d => d.id === 'ACTIVE_SCAN');
        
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
            isKioskDefault: fetchedDevices.length === 0,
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
        
        setDevices([...defaultDevices, ...fetchedDevices]);
      })
      .catch(() => {
        // If fetch fails, show default devices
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
      });
  }, []);


  // ========================
  // ACTIONS
  // ========================

  const testConnection = async (id: string) => {
    setTestingId(id);
    try {
      const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
      const res = await fetch(`${API_BASE}/stats`);
      if (!res.ok) throw new Error();

      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach(t => t.stop());

      setDevices(prev =>
        prev.map(d =>
          d.id === id ? { ...d, status: 'ONLINE', lastUsed: Date.now() } : d
        )
      );
    } catch {
      setDevices(prev =>
        prev.map(d =>
          d.id === id ? { ...d, status: 'OFFLINE' } : d
        )
      );
    } finally {
      setTestingId(null);
    }
  };

  const togglePrimary = (id: string) => {
    setDevices(prev => prev.map(d => ({ ...d, isKioskDefault: d.id === id })));
  };

  const deleteDevice = async (id: string) => {
    // Prevent deletion of default virtual devices
    if (id === 'KIOSK_MODE' || id === 'ACTIVE_SCAN') {
      alert("Cannot delete default virtual devices.");
      return;
    }
    
    if (!window.confirm("Purge node configuration?")) return;

    const userId = localStorage.getItem("userId");
    const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';

    try {
      await fetch(`${API_BASE}/devices/${id}`, {
        method: "DELETE",
        headers: {
          "X-User-Id": userId!
        }
      });

      // Update UI only after backend success
      setDevices(prev => prev.filter(d => d.id !== id));
    } catch (err) {
      alert("Failed to delete device");
    }
  };


  const handleAdd = async () => {
    const device: CameraDevice = {
      id: newDevice.name.toUpperCase().replace(/\s+/g, '_') + '_' + Math.floor(Math.random() * 1000),
      name: newDevice.name,
      location: newDevice.location,
      type: newDevice.type,
      role: newDevice.role,
      mode: newDevice.mode,
      status: 'OFFLINE',
      isKioskDefault: devices.length === 0,
      lastUsed: 0
    };

    const userId = localStorage.getItem("userId");
    const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
    await fetch(`${API_BASE}/devices`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-User-Id": userId!
      },
      body: JSON.stringify({ id: device.id })
    });

    setDevices(prev => [...prev, device]);
    setIsAdding(false);
  };


  return (
    <div className="animate-in fade-in duration-500 min-h-screen "
    style={{ backgroundColor: 'var(--bg-main)' }}>
      <header className="mb-14 flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div>
          <h1 className="flex items-center gap-3 text-4xl font-black text-slate-950 mb-3 uppercase tracking-tighter">
            <i className="fas fa-camera-rotate text-4xl opacity-80"></i>
            <span>Node Infrastructure</span>
          </h1>

          <p className="text-slate-900 font-bold uppercase tracking-widest text-[10px]">
            Active hardware endpoints & biometric sensor grid.
          </p>
        </div>

        <button 
          onClick={() => setIsAdding(true)}
          className="px-8 py-4 bg-slate-950 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl hover:scale-105 transition-all flex items-center gap-4"
        >
          <i className="fas fa-plus"></i>
          Deploy New Node
        </button>
      </header>

      {isAdding && (
        <div
          className="mb-10 p-10 rounded-[3rem] shadow-2xl"
          style={{
            backgroundColor: 'var(--card-bg)',
            border: '1px solid var(--card-border)'
          }}
        >
           <h3 className="text-lg font-black text-slate-950 mb-8 uppercase tracking-tighter">Provisioning Protocol</h3>
           <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-10">
              <div className="space-y-3">
                <label className="text-[10px] font-black text-slate-950 uppercase tracking-widest ml-1">Friendly Name</label>
                <input required type="text" value={newDevice.name} onChange={(e) => setNewDevice({...newDevice, name: e.target.value})} className="w-full bg-slate-50 border border-slate-300 rounded-2xl px-6 py-4 text-sm font-black text-slate-950 focus:border-slate-950 shadow-inner" placeholder="e.g. Reception Alpha"style={{
                  backgroundColor: 'var(--input-bg)',
                  border: '1px solid var(--input-border)',
                  color: 'var(--text-primary)'
                }} />
              </div>
              <div className="space-y-3">
                <label className="text-[10px] font-black text-slate-950 uppercase tracking-widest ml-1">Station ID / Location</label>
                <input required type="text" value={newDevice.location} onChange={(e) => setNewDevice({...newDevice, location: e.target.value})} className="w-full bg-slate-50 border border-slate-300 rounded-2xl px-6 py-4 text-sm font-black text-slate-950 focus:border-slate-950 shadow-inner" placeholder="Block C - Level 2" style={{
                    backgroundColor: 'var(--input-bg)',
                    border: '1px solid var(--input-border)',
                    color: 'var(--text-primary)'
                  }}/>
              </div>
              <div className="space-y-3">
                <label className="text-[10px] font-black text-slate-950 uppercase tracking-widest ml-1">Infrastructure Role</label>
                <select value={newDevice.role} onChange={(e) => setNewDevice({...newDevice, role: e.target.value as DeviceRole})} className="w-full bg-slate-50 border border-slate-300 rounded-2xl px-6 py-4 text-sm font-black text-slate-950"style={{
                    backgroundColor: 'var(--input-bg)',
                    border: '1px solid var(--input-border)',
                    color: 'var(--text-primary)'
                  }}>
                  <option value="ENTRY_GATE">Main Entry Gate</option>
                  <option value="CLASSROOM">Classroom Monitor</option>
                  <option value="LAB">Research Laboratory</option>
                  <option value="OFFICE">Administrative Office</option>
                </select>
              </div>
           </div>
           <div className="flex justify-end gap-4">
              <button onClick={() => setIsAdding(false)} className="px-8 py-3 text-[10px] font-black uppercase text-slate-500">Cancel</button>
              <button onClick={handleAdd} disabled={!newDevice.name} className="px-10 py-4 rounded-xl bg-slate-950 text-white text-[10px] font-black uppercase tracking-widest shadow-xl active:scale-95 disabled:opacity-30">Register Node</button>
           </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {devices.map((device) => (
          <div key={device.id} className={`bg-white p-6 rounded-[2rem] border-2 shadow-sm relative group hover:shadow-xl transition-all ${device.isKioskDefault ? 'border-slate-950' : 'border-slate-200'}`}style={{
            backgroundColor: 'var(--card-bg)',
            border: device.isKioskDefault
              ? '2px solid var(--text-primary)'
              : '1px solid var(--card-border)',
            color: 'var(--text-primary)'
          }}>
            {device.isKioskDefault && (
              <div className="absolute -top-2 left-6 bg-slate-950 text-white px-3 py-1 rounded-full text-[7px] font-black uppercase tracking-widest">
                Primary Node
              </div>
            )}
            
            <div className="flex justify-between items-start mb-6">
               <div className={`w-12 h-12 rounded-xl flex items-center justify-center border transition-all ${device.status === 'ONLINE' ? 'bg-emerald-500 text-white border-emerald-400' : 'bg-slate-100 text-slate-950 border-slate-200'}`}>
                  <i className={`fas ${device.role === 'ENTRY_GATE' ? 'fa-door-open' : 'fa-video'} text-lg`}></i>
               </div>
               <button onClick={() => deleteDevice(device.id)} className="w-8 h-8 rounded-lg bg-slate-50 text-slate-300 hover:text-red-600 hover:bg-red-50 transition-all flex items-center justify-center">
                  <i className="fas fa-trash-can text-xs"></i>
               </button>
            </div>

            <h3 className="text-lg font-black text-slate-950 uppercase tracking-tighter mb-1">{device.name}</h3>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-6">{device.id}</p>

            <div className="grid grid-cols-2 gap-2 mb-6">
               <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-center" style={{
                    backgroundColor: 'var(--input-bg)',
                    border: '1px solid var(--card-border)'
                  }}>
                  <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest mb-1">State</p>
                  <p className={`text-[9px] font-black uppercase tracking-tight ${device.status === 'ONLINE' ? 'text-emerald-600' : 'text-slate-400'}`}>{device.status}</p>
               </div>
               <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-center" style={{
                    backgroundColor: 'var(--input-bg)',
                    border: '1px solid var(--card-border)'
                  }}>
                  <p className="text-[7px] font-black text-slate-400 uppercase tracking-widest mb-1">Role</p>
                  <p className="text-[9px] font-black text-slate-950 uppercase tracking-tight">{device.role ? device.role.replace('_', ' ') : 'Unknown'}</p>
               </div>
            </div>

            <div className="space-y-2">
              <button 
                onClick={() => testConnection(device.id)}
                disabled={testingId === device.id}
                className="w-full py-3 rounded-xl bg-white border border-slate-300 text-slate-950 text-[9px] font-black uppercase tracking-widest hover:border-slate-950 transition-all flex items-center justify-center gap-2"
              >
                {testingId === device.id ? <i className="fas fa-spinner fa-spin text-xs"></i> : <i className="fas fa-plug-circle-check text-xs"></i>}
                {testingId === device.id ? 'Handshake...' : 'Check Neural Link'}
              </button>
              
              {!device.isKioskDefault && (
                <button 
                  onClick={() => togglePrimary(device.id)}
                  className="w-full py-3 rounded-xl bg-slate-50 text-slate-500 text-[9px] font-black uppercase tracking-widest hover:bg-slate-950 hover:text-white transition-all"
                >
                  Mark as Primary
                </button>
              )}
            </div>
          </div>
        ))}

        {devices.length === 0 && (
          <div className="col-span-full py-20 bg-slate-50 rounded-[4rem] border-2 border-dashed border-slate-200 flex flex-col items-center justify-center text-center px-10"style={{
              backgroundColor: 'var(--card-bg)',
              borderColor: 'var(--card-border)'
            }}>
             <i className="fas fa-network-wired text-4xl text-slate-200 mb-6"></i>
             <p className="text-xl font-black text-slate-950 uppercase tracking-tighter">No Active Nodes Provisioned</p>
             <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-2">Add your local hardware to begin biometric sampling.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default DeviceManager;
