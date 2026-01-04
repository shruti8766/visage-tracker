
import React, { useState, useRef, useEffect } from 'react';

interface RegisterFaceProps {
  onComplete: () => void;
  onCancel: () => void;
}

const POSES = [
  { text: "Look Directly Center", icon: "fa-bullseye", highlight: "center" },
  { text: "Turn Slowly Left", icon: "fa-arrow-left", highlight: "left" },
  { text: "Hold Left Pose...", icon: "fa-arrow-left", highlight: "left" },
  { text: "Turn Slowly Right", icon: "fa-arrow-right", highlight: "right" },
  { text: "Hold Right Pose...", icon: "fa-arrow-right", highlight: "right" },
  { text: "Tilt Head Slightly Up", icon: "fa-arrow-up", highlight: "up" },
  { text: "Hold Upward Pose...", icon: "fa-arrow-up", highlight: "up" },
  { text: "Tilt Head Slightly Down", icon: "fa-arrow-down", highlight: "down" },
  { text: "Look Center & Smile", icon: "fa-face-smile", highlight: "center" },
  { text: "Final Frontal Scan", icon: "fa-camera", highlight: "center" }
];

const RegisterFace: React.FC<RegisterFaceProps> = ({ onComplete, onCancel }) => {
  const [step, setStep] = useState<'info' | 'capture' | 'success'>('info');
  const [formData, setFormData] = useState({
    name: '',
    studentId: '',
    email: '',
    institution: 'VisageTrack Campus'
  });
  const [capturedFrames, setCapturedFrames] = useState<string[]>([]);
  const [currentPoseIndex, setCurrentPoseIndex] = useState(0);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [shutterFlash, setShutterFlash] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(document.createElement('canvas'));

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user' 
        } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        streamRef.current = stream;
      }
    } catch (err) {
      alert("Hardware busy or access denied. Ensure camera permissions are granted.");
      setStep('info');
    }
  };

  useEffect(() => {
    if (step === 'capture') startCamera();
    return () => {
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    };
  }, [step]);

  const captureFrame = () => {
    if (!videoRef.current) return null;
    const canvas = canvasRef.current;
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Mirror for the backend ingestion
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      
      setShutterFlash(true);
      setTimeout(() => setShutterFlash(false), 100);
      
      return canvas.toDataURL('image/jpeg', 0.8);
    }
    return null;
  };

  const handleFullEnrollment = async () => {
    setIsCapturing(true);
    setStatusMsg('Calibrating Biometrics...');
    let userId = localStorage.getItem("userId");

    if (!userId) {
      const storedUser = localStorage.getItem("visagetrack_user");
      if (storedUser) {
        try {
          const parsed = JSON.parse(storedUser);
          if (parsed?.id) {
            userId = parsed.id;
            localStorage.setItem("userId", userId); // repair for rest of session
          }
        } catch (e) {
          console.error("Failed to parse visagetrack_user", e);
        }
      }
    }

    if (!userId) {
      alert("Not authenticated. Please log in again.");
      onCancel();
      return;
    }

    try {
      const frames: string[] = [];
      // GUIDED LOOP - Slower cadence for human adjustment
      for (let i = 0; i < POSES.length; i++) {
        setCurrentPoseIndex(i);
        // Wait 3 seconds per pose for user to read and adjust
        await new Promise(r => setTimeout(r, 3000));
        
        const frame = captureFrame();
        if (frame) {
          frames.push(frame);
          setCapturedFrames(prev => [...prev, frame]);
        }
      }

      // TRANSMISSION PHASE
      setIsSyncing(true);
      setStatusMsg('Ingesting Identity Data...');
      
      const metadata = new FormData();
      metadata.append('student_id', formData.studentId);
      metadata.append('name', formData.name);
      metadata.append('email', formData.email);
      metadata.append('institution', formData.institution);

      const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';

      const regRes = await fetch(`${API_BASE}/register`, {
        method: "POST",
        headers: {
          "X-User-Id": userId
        },
        body: metadata
      });

      if (!regRes.ok) {
        const err = await regRes.json();
        throw new Error(err.detail || "Registration failed.");
      }

      setStatusMsg('Generating Neural Embeddings...');
      const enrollRes = await fetch(`${API_BASE}/enroll-face`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Id': userId
        },
        body: JSON.stringify({
          student_id: formData.studentId,
          frames
        })
      });


      if (!enrollRes.ok) throw new Error("Facial extraction failed. Please ensure face is clear.");

      setStatusMsg('Enrollment Secured.');
      
      // Show success screen
      setTimeout(() => {
        setStep('success');
        setIsSyncing(false);
      }, 1500);

    } catch (err: any) {
      alert(`Provisioning Error: ${err.message}`);
      setIsCapturing(false);
      setIsSyncing(false);
      setCapturedFrames([]);
      setCurrentPoseIndex(0);
    }
  };

  // Success Screen
  if (step === 'success') {
    return (
      <div
        className="min-h-screen w-full py-6 flex flex-col items-center justify-center animate-in fade-in"
        style={{ backgroundColor: 'var(--bg-main)' }}
      >
        <div
          className="p-16 rounded-[4rem] shadow-2xl card max-w-2xl text-center"
          style={{
            backgroundColor: 'var(--card-bg)',
            border: '1px solid var(--card-border)'
          }}
        >
          {/* Success Icon */}
          <div className="relative mb-10">
            <div className="w-32 h-32 rounded-full bg-emerald-500 flex items-center justify-center mx-auto shadow-[0_0_60px_rgba(16,185,129,0.4)] animate-in zoom-in duration-500">
              <i className="fas fa-check text-6xl text-white"></i>
            </div>
            <div className="absolute inset-0 w-32 h-32 rounded-full bg-emerald-500/20 animate-ping mx-auto"></div>
          </div>

          {/* Success Message */}
          <h2 className="text-4xl font-black text-slate-950 mb-4 uppercase tracking-tighter animate-in slide-in-from-bottom-4 duration-700">
            Registration Successful!
          </h2>
          <p className="text-slate-600 font-bold text-lg mb-8 animate-in slide-in-from-bottom-4 duration-700 delay-100">
            <span className="text-slate-950 font-black">{formData.name}</span> has been successfully enrolled in the system.
          </p>

          {/* Student Details */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 mb-10 animate-in slide-in-from-bottom-4 duration-700 delay-200">
            <div className="grid grid-cols-2 gap-6 text-left">
              <div>
                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2">Student ID</p>
                <p className="text-sm font-black text-slate-950">{formData.studentId}</p>
              </div>
              <div>
                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2">Email</p>
                <p className="text-sm font-black text-slate-950">{formData.email}</p>
              </div>
            </div>
          </div>

          {/* Status Indicators */}
          <div className="flex items-center justify-center gap-6 mb-10 animate-in slide-in-from-bottom-4 duration-700 delay-300">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
              <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Biometric Data Stored</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
              <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Ready for Recognition</span>
            </div>
          </div>

          {/* Action Button */}
          <button
            onClick={onComplete}
            className="bg-slate-950 text-white px-16 py-5 rounded-3xl font-black uppercase text-[11px] tracking-widest shadow-2xl hover:scale-105 active:scale-95 transition-all animate-in slide-in-from-bottom-4 duration-700 delay-400"
          >
            <i className="fas fa-arrow-left mr-3"></i>
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (step === 'info') {
    return (
        <div
          className="min-h-screen w-full py-6 animate-in fade-in flex flex-col items-center"
          style={{ backgroundColor: 'var(--bg-main)' }}
        >

        {/* <div className="bg-white p-12 md:p-16 rounded-[3.5rem] border border-slate-200 shadow-2xl"> */}
        <div
          className="p-12 rounded-[3.5rem] shadow-2xl card"
          style={{
            backgroundColor: 'var(--card-bg)',
            border: '1px solid var(--card-border)'
          }}
        >
          <header className="text-center mb-12">
            <div className="w-20 h-20 rounded-3xl bg-slate-950 flex items-center justify-center mx-auto mb-8 shadow-xl">
              <i className="fas fa-user-plus text-3xl text-white"></i>
            </div>
            <h2 className="text-3xl font-black text-slate-950 mb-2 uppercase tracking-tighter">New Enrollment</h2>
            <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px]">Institutional Directory provisioning</p>
          </header>

          <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); setStep('capture'); }}>
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-950 ml-1">Serial ID</label>
                <input required type="text" placeholder="e.g. STU-101" className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 text-sm font-bold text-slate-950 focus:border-slate-950 outline-none transition-all" value={formData.studentId} onChange={e => setFormData({...formData, studentId: e.target.value})} />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-950 ml-1">Legal Name</label>
                <input required type="text" placeholder="John Doe" className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 text-sm font-bold text-slate-950 focus:border-slate-950 outline-none transition-all" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-950 ml-1">Email</label>
              <input required type="email" placeholder="name@institution.edu" className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 text-sm font-bold text-slate-950 focus:border-slate-950 outline-none transition-all" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
            </div>
            <div className="flex gap-4 pt-8">
              <button type="button" onClick={onCancel} className="flex-1 py-4 border border-slate-200 rounded-xl font-black uppercase text-[10px] tracking-widest hover:bg-slate-50">Cancel</button>
              <button type="submit" className="flex-1 py-4 bg-slate-950 text-white rounded-xl font-black uppercase text-[10px] tracking-widest shadow-xl hover:bg-slate-800">Proceed to Capture</button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const currentHighlight = POSES[currentPoseIndex]?.highlight;

  return (
    <div className="max-w-6xl mx-auto py-6 animate-in fade-in flex flex-col items-center"
    style={{ backgroundColor: 'var(--bg-main)' }}
    >
      <header className="text-center mb-8">
        <h2 className="text-4xl font-black text-slate-950 uppercase tracking-tighter">Biometric Ingestion</h2>
        <p className="text-slate-500 font-black uppercase tracking-[0.3em] text-[10px]">Identity Synchronization Sequence Active</p>
      </header>

      {/* Main Video Area */}
      <div className="relative aspect-video w-full max-w-5xl bg-slate-950 rounded-[4rem] overflow-hidden border-[14px] border-white shadow-[0_40px_100px_rgba(0,0,0,0.1)] flex items-center justify-center">
        <video 
          ref={videoRef} 
          autoPlay 
          playsInline 
          muted 
          className="w-full h-full object-cover scale-x-[-1] brightness-110 opacity-100 transition-opacity" 
        />
        
        {/* SHUTTER EFFECT */}
        {shutterFlash && <div className="absolute inset-0 bg-white/80 z-50 animate-out fade-out duration-150"></div>}

        {/* GUIDANCE HUD */}
        <div className="absolute inset-0 flex flex-col items-center justify-between p-12 pointer-events-none">
           {/* HUD Targets */}
           <div className="w-80 h-80 border-2 border-white/10 rounded-[6rem] relative flex items-center justify-center">
              <div className="scan-line !bg-white/10"></div>
              {/* Conditional Highlight Indicators */}
              <div className={`absolute top-0 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full transition-all duration-700 ${currentHighlight === 'up' ? 'bg-emerald-500 shadow-[0_0_20px_rgba(16,185,129,1)]' : 'bg-white/20'}`}></div>
              <div className={`absolute bottom-0 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full transition-all duration-700 ${currentHighlight === 'down' ? 'bg-emerald-500 shadow-[0_0_20px_rgba(16,185,129,1)]' : 'bg-white/20'}`}></div>
              <div className={`absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full transition-all duration-700 ${currentHighlight === 'right' ? 'bg-emerald-500 shadow-[0_0_20px_rgba(16,185,129,1)]' : 'bg-white/20'}`}></div>
              <div className={`absolute right-0 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full transition-all duration-700 ${currentHighlight === 'left' ? 'bg-emerald-500 shadow-[0_0_20px_rgba(16,185,129,1)]' : 'bg-white/20'}`}></div>
              
              {/* Face Frame */}
              <div className="absolute inset-4 border border-white/5 rounded-[5rem]"></div>
           </div>

           {/* DYNAMIC INSTRUCTION BOX */}
           <div className="w-full max-w-xl bg-slate-950/90 backdrop-blur-2xl px-12 py-8 rounded-[3rem] border border-white/10 text-center shadow-2xl animate-in slide-in-from-bottom-12 duration-700">
              <div className="flex items-center justify-center gap-6 mb-5">
                 <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center">
                    <i className={`fas ${POSES[currentPoseIndex].icon} text-emerald-400 text-2xl animate-pulse`}></i>
                 </div>
                 <h3 className="text-2xl font-black text-white uppercase tracking-tighter">
                   {isSyncing ? 'System Syncing...' : POSES[currentPoseIndex].text}
                 </h3>
              </div>
              
              {/* Progress Tracker */}
              <div className="flex justify-between items-center mb-3">
                 <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Pose {currentPoseIndex + 1} of {POSES.length}</span>
                 <span className="text-[9px] font-black text-emerald-500 uppercase tracking-widest">{Math.round(((currentPoseIndex + 1) / POSES.length) * 100)}% Complete</span>
              </div>
              <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden border border-white/5">
                 <div 
                   className="h-full bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.5)] transition-all duration-1000" 
                   style={{ width: `${((currentPoseIndex + 1) / POSES.length) * 100}%` }}
                 ></div>
              </div>
           </div>
        </div>

        {/* Syncing Overlay - Final Step Only */}
        {isSyncing && (
          <div className="absolute inset-0 bg-slate-950/95 backdrop-blur-3xl z-[100] flex flex-col items-center justify-center text-center p-12">
             <div className="w-20 h-20 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-10 shadow-[0_0_40px_rgba(16,185,129,0.3)]"></div>
             <p className="text-white text-3xl font-black uppercase tracking-tighter mb-4">{statusMsg}</p>
             <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.4em] animate-pulse">Establishing Biometric Persistence...</p>
          </div>
        )}
      </div>

      {/* Snapshot Preview Strip */}
      <div className="mt-10 w-full max-w-5xl bg-white p-6 rounded-[2.5rem] border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between mb-6">
           <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-4">Biometric Sample sequence</h4>
           <div className="flex gap-1.5 px-4">
              {Array.from({ length: POSES.length }).map((_, i) => (
                <div key={i} className={`w-2 h-2 rounded-full ${capturedFrames.length > i ? 'bg-emerald-500' : 'bg-slate-200'}`}></div>
              ))}
           </div>
        </div>
        <div className="grid grid-cols-10 gap-3 px-2">
           {Array.from({ length: POSES.length }).map((_, i) => (
             <div key={i} className={`aspect-[3/4] rounded-xl border-2 overflow-hidden transition-all duration-500 ${capturedFrames[i] ? 'border-emerald-500 scale-105 shadow-lg' : 'border-slate-100 bg-slate-50 border-dashed opacity-40'}`}>
               {capturedFrames[i] ? (
                 <img src={capturedFrames[i]} className="w-full h-full object-cover grayscale" alt={`Sample ${i}`} />
               ) : (
                 <div className="w-full h-full flex items-center justify-center">
                    <i className={`fas ${i === currentPoseIndex ? 'fa-circle-notch fa-spin' : 'fa-camera'} text-slate-300 text-xs`}></i>
                 </div>
               )}
             </div>
           ))}
        </div>
      </div>

      {/* Action Bar */}
      <div className="mt-12 flex gap-6">
        {!isCapturing && (
          <>
            <button onClick={onCancel} className="bg-white border border-slate-300 text-slate-600 px-10 py-5 rounded-3xl font-black uppercase text-[11px] tracking-widest hover:border-slate-950 hover:text-slate-950 transition-all">Abort Enrollment</button>
            <button onClick={handleFullEnrollment} className="bg-slate-950 text-white px-16 py-5 rounded-3xl font-black uppercase text-[11px] tracking-widest shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center gap-4">
              <i className="fas fa-play"></i>
              Begin Guided Capture
            </button>
          </>
        )}
        {isCapturing && !isSyncing && (
           <div className="px-12 py-5 bg-slate-50 border border-slate-200 text-slate-400 rounded-3xl font-black uppercase text-[11px] tracking-[0.3em] flex items-center gap-4">
             <i className="fas fa-satellite-dish animate-pulse"></i>
             System sampling: Follow Guidance
           </div>
        )}
      </div>
    </div>
  );
};

export default RegisterFace;
