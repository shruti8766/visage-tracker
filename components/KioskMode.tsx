import React, { useState, useRef, useEffect } from 'react';
import { FaceRecord, AttendanceEntry } from '../types';

interface KioskModeProps {
  records: FaceRecord[];
  onMarkAttendance: (entry: AttendanceEntry) => void;
  onExit: () => void;
  deviceName: string;
  deviceId: string;
}

const KioskMode: React.FC<KioskModeProps> = ({ records, onMarkAttendance, onExit, deviceName, deviceId }) => {
  const [kioskState, setKioskState] = useState<'IDLE' | 'SUCCESS'>('IDLE');
  const [identifiedName, setIdentifiedName] = useState<string | null>(null);
  const [lastMatchId, setLastMatchId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('Initializing Biometric Core...');
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(document.createElement('canvas'));
  const lastSeenRef = useRef<Record<string, number>>({});
  
  // Cache fetched student names to avoid repeated requests
  const nameCacheRef = useRef<Record<string, string>>({});

  const getUserId = () => {
    const direct = localStorage.getItem('userId');
    if (direct && direct !== 'null') return direct;

    const userStr = localStorage.getItem('user');
    if (userStr) {
      try {
        const u = JSON.parse(userStr);
        if (u?.id) return u.id;
      } catch {}
    }

    const visage = localStorage.getItem('visagetrack_user');
    if (visage) {
      try {
        const u = JSON.parse(visage);
        if (u?.id) return u.id;
      } catch {}
    }

    return null;
  };

  useEffect(() => {
  const startKiosk = async () => {
    try {
      // 🎥 Start camera
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          facingMode: 'user'
        }
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      streamRef.current = stream;
      setStatusMsg('Establishing Neural Link...');

      // 👤 Get logged-in user
      const userId = getUserId();
      if (!userId) {
        setStatusMsg('Authentication Required');
        onExit();
        return;
      }

      // � Use REST polling instead of WebSocket (Firebase doesn't support WS well)
      setStatusMsg('Sensor Grid Active');
      
      const pollInterval = setInterval(async () => {        if (!stream || !videoRef.current) return;
        
        let data;
        try {
          // Capture frame from video
          const canvas = document.createElement('canvas');
          canvas.width = videoRef.current.videoWidth;
          canvas.height = videoRef.current.videoHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          
          ctx.drawImage(videoRef.current, 0, 0);
          const frameData = canvas.toDataURL('image/jpeg', 0.85);
          
          // Send to process-frame endpoint
          const response = await fetch('https://visage-api-aso3bjldka-uc.a.run.app/process-frame', {
            method: 'POST',
            headers: {
              'X-User-Id': userId,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              frame: frameData,
              device_id: deviceId
            })
          });
          
          if (!response.ok) return;
          data = await response.json();
        } catch (error) {
          console.error('Frame processing error:', error);
          return;
        }
        
        if (!data.matches || data.matches.length === 0) return;

        // 🎯 Pick best match
        const match = [...data.matches].sort(
          (a: any, b: any) => b.confidence - a.confidence
        )[0];

        // ⏱️ Prevent duplicate scans
        const now = Date.now();
        const lastSeen = lastSeenRef.current[match.student_id] || 0;
        if (now - lastSeen < 8000) return;
        lastSeenRef.current[match.student_id] = now;

        // 🧠 NAME RESOLUTION (FINAL LOGIC)
        let name: string | null = null;

        // 1️⃣ WebSocket name (authoritative)
        if (match.student_name && match.student_name.trim()) {
          name = match.student_name.trim();
        }

        // 2️⃣ Cache fallback
        if (!name && nameCacheRef.current[match.student_id]) {
          name = nameCacheRef.current[match.student_id];
        }

        // 3️⃣ REST fallback (only once)
        if (!name) {
          try {
            const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
            const res = await fetch(
              `${API_BASE}/students/${match.student_id}`,
              { headers: { 'X-User-Id': userId } }
            );
            if (res.ok) {
              const student = await res.json();
              name = student.name;
              nameCacheRef.current[match.student_id] = name;
            }
          } catch {}
        }

        // 4️⃣ Absolute fallback
        if (!name) name = match.student_id;

        // ✅ Update UI
        setIdentifiedName(name);
        setLastMatchId(match.student_id);
        setKioskState('SUCCESS');

        // 📡 Sync attendance
        setTimeout(() => {
          const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
          fetch(`${API_BASE}/attendance/sync`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-User-Id': userId
            },
            body: JSON.stringify({
              student_id: match.student_id,
              confidence: match.confidence,
              timestamp: Date.now(),
              camera_id: deviceId
            })
          });
        }, 300);
        // 📊 Get calibrated confidence
        const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
        const res = await fetch(
          `${API_BASE}/attendance/latest/${match.student_id}`,
          { headers: { 'X-User-Id': userId } }
        );
        const json = await res.json();
        const realConfidence = json.confidence ?? match.confidence;

        onMarkAttendance({
          id: `kiosk-${Date.now()}-${match.student_id}`,
          studentId: match.student_id,
          personName: name,
          timestamp: Date.now(),
          confidence: realConfidence,
          status: 'PRESENT',
          sessionId: 'KIOSK_SESSION',
          deviceId
        });

        // 🔄 Reset kiosk after 8s
        setTimeout(() => {
          setKioskState('IDLE');
          setIdentifiedName(null);
          setTimeout(() => setLastMatchId(null), 8000);
        }, 8000);
      }, 1000); // Poll every 1000ms (1 second) - optimized for performance
      
      // Store interval for cleanup
      socketRef.current = { close: () => clearInterval(pollInterval) } as any;
    } catch (err) {
      console.error('Kiosk Hardware Error:', err);
      alert('Camera access denied or unavailable.');
      onExit();
    }
  };

  startKiosk();

  return () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    socketRef.current?.close();
  };
}, [deviceId, onMarkAttendance, onExit]);


  useEffect(() => {
    if (kioskState !== 'IDLE') return;

    const interval = setInterval(() => {
      if (
        socketRef.current?.readyState === WebSocket.OPEN &&
        videoRef.current &&
        videoRef.current.videoWidth > 0
      ) {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = 640;
        canvas.height = Math.round(
          (640 / videoRef.current.videoWidth) * videoRef.current.videoHeight
        );

        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);

        socketRef.current.send(JSON.stringify({
          frame: canvas.toDataURL('image/jpeg', 0.85),
          timestamp: Date.now()
        }));
      }
    }, 350);

  return () => clearInterval(interval);
}, [kioskState]);

  return (
    <div className="fixed inset-0 bg-slate-950 z-[9999] flex items-center justify-center overflow-hidden select-none">
      {/* Background Video - toned down transitions (no heavy scaling/
  return (
    <div className="fixed inset-0 bg-slate-950 z-[9999] flex items-center justify-center overflow-hidden select-none">
      {/* Background Video - toned down transitions (no heavy scaling/blur to avoid "disappearing" feel) */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 w-full h-full object-cover scale-x-[-1] brightness-[0.7] contrast-125 transition-all duration-1000 ${kioskState === 'SUCCESS' ? 'opacity-30' : 'opacity-60 grayscale'}`}
      />

      <div className="relative z-10 w-full h-full flex flex-col items-center justify-between py-10 px-6">
        {/* Header - smaller text */}
        <div className="flex flex-col items-center gap-6">
          <div className="w-20 h-20 bg-white rounded-[1.5rem] shadow-2xl border-4 border-white/10 flex items-center justify-center">
            <img src="logo.png" alt="Logo" className="w-full h-full object-contain p-4" />
          </div>
          <div className="text-center">
            <h1 className="text-white text-sm font-black uppercase tracking-[0.6em] opacity-50">VisageTrack Intelligence</h1>
            <div className="flex items-center justify-center gap-4 mt-3">
              <div className="flex items-center gap-2 bg-white/5 border border-white/10 px-4 py-1.5 rounded-full">
                <div className={`w-1.5 h-1.5 rounded-full animate-pulse ${statusMsg.includes('Active') ? 'bg-emerald-500' : 'bg-red-500'}`} />
                <span className="text-white/80 text-[10px] font-black uppercase tracking-widest">{statusMsg}</span>
              </div>
              <div className="bg-white/5 border border-white/10 px-4 py-1.5 rounded-full">
                <span className="text-white/40 text-[10px] font-black uppercase tracking-widest">{deviceName}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center Content - stable positioning, fade transitions only (no zoom/scale shifts) */}
        <div className="flex-1 w-full flex items-center justify-center relative">
          {/* Reticle - no scaling in success to prevent movement */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[80vmin] h-[80vmin] pointer-events-none">
            <div className={`absolute inset-0 border-[3vmin] rounded-[6vmin] transition-colors duration-1000 ${kioskState === 'SUCCESS' ? 'border-emerald-500 shadow-[0_0_120px_rgba(16,185,129,0.5)]' : 'border-white/10'}`} />
            <div className="absolute -top-[3vmin] -left-[3vmin] w-[20vmin] h-[20vmin] border-t-[3vmin] border-l-[3vmin] border-white rounded-tl-[6vmin]" />
            <div className="absolute -top-[3vmin] -right-[3vmin] w-[20vmin] h-[20vmin] border-t-[3vmin] border-r-[3vmin] border-white rounded-tr-[6vmin]" />
            <div className="absolute -bottom-[3vmin] -left-[3vmin] w-[20vmin] h-[20vmin] border-b-[3vmin] border-l-[3vmin] border-white rounded-bl-[6vmin]" />
            <div className="absolute -bottom-[3vmin] -right-[3vmin] w-[20vmin] h-[20vmin] border-b-[3vmin] border-r-[3vmin] border-white rounded-br-[6vmin]" />
          </div>

          {/* State Content - fade in/out smoothly, same positioning */}
          <div className="text-center z-20 absolute inset-0 flex items-center justify-center">
            <div className={`transition-opacity duration-1000 ${kioskState === 'IDLE' ? 'opacity-100' : 'opacity-0'}`}>
              <div className="flex flex-col items-center gap-8">
                <div className="w-24 h-24 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                  <i className="fas fa-face-viewfinder text-white/10 text-2xl" />
                </div>
                <p className="text-white/30 text-lg font-black uppercase tracking-[0.3em]">Face Alignment Required</p>
              </div>
            </div>

            <div className={`absolute inset-0 flex items-center justify-center transition-opacity duration-1000 ${kioskState === 'SUCCESS' ? 'opacity-100' : 'opacity-0'}`}>
              <div className="flex flex-col items-center">
                <div className="w-40 h-40 bg-emerald-500 rounded-full flex items-center justify-center mb-10 shadow-[0_0_100px_rgba(16,185,129,0.7)] border-[8px] border-white">
                  <i className="fas fa-check text-white text-6xl" />
                </div>
                <p className="text-white text-3xl font-black uppercase tracking-tight mb-4">Verified</p>
                <p className="text-emerald-400 text-2xl font-bold uppercase tracking-widest mb-8">{identifiedName}</p>
                <div className="px-8 py-3 bg-white/10 rounded-3xl border border-white/10 backdrop-blur">
                  <p className="text-white/60 text-xs font-black uppercase tracking-[0.3em]">Record Synchronized</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer - smaller text and padding */}
        <div className="flex flex-col items-center gap-6">
          <div className={`px-10 py-3 rounded-2xl border-2 font-black text-2xl uppercase tracking-[0.3em] shadow-lg transition-all duration-1000 ${kioskState === 'SUCCESS' ? 'bg-emerald-500 text-white border-emerald-300' : 'bg-white/5 text-white/20 border-white/10 backdrop-blur-xl'}`}>
            {kioskState === 'SUCCESS' ? 'ACCESS GRANTED' : 'STANDING BY'}
          </div>
          <p className="text-white/10 text-[9px] font-black uppercase tracking-[0.5em]">Powered by VisageTrack Neural Core v4.0</p>
        </div>

        {/* Go Back Button - More Visible */}
        <button
          onClick={onExit}
          className="absolute top-10 left-10 flex items-center gap-3 px-6 py-3 rounded-full bg-white/10 backdrop-blur-xl border border-white/20 text-white hover:bg-white/20 hover:border-white/40 transition-all shadow-lg group"
          title="Return to Dashboard"
        >
          <i className="fas fa-arrow-left text-base group-hover:transform group-hover:-translate-x-1 transition-transform" />
          <span className="text-xs font-black uppercase tracking-widest">Exit Kiosk</span>
        </button>
      </div>
    </div>
  );
};

export default KioskMode;
