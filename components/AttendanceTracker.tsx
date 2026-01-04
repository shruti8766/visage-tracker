
import React, { useState, useRef, useEffect } from 'react';
import { AttendanceEntry, FaceRecord, CameraDevice } from '../types';

interface AttendanceTrackerProps {
  records: FaceRecord[];
  selectedDevice?: CameraDevice;
  onMarkAttendance: (entry: AttendanceEntry) => void;
  onClose: () => void;
}

const AttendanceTracker: React.FC<AttendanceTrackerProps> = ({ records, selectedDevice, onMarkAttendance, onClose }) => {
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState<'IDLE' | 'MATCHED' | 'CONNECTING'>('IDLE');
  const [lastMatches, setLastMatches] = useState<any[]>([]);
  const [recentDetections, setRecentDetections] = useState<AttendanceEntry[]>([]);
  
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(document.createElement('canvas'));
  const lastProcessedRef = useRef<number>(0);
  

  // Fallback to PRIMARY_NODE_01 if no device selected
  const deviceId = selectedDevice?.id || 'PRIMARY_NODE_01';
  

  const startCamera = async () => {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }

      // Get available devices and choose the best one
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(device => device.kind === 'videoinput');

      // Try to get highest quality camera
      const constraints = {
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
          facingMode: 'user',
          // Add additional constraints for better quality
          resizeMode: 'crop-and-scale',
          aspectRatio: 1.7777777778 // 16:9
        },
        audio: false
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        
        // Wait for video to be ready with better error handling
        await new Promise((resolve, reject) => {
          videoRef.current.onloadedmetadata = () => {
            videoRef.current.play()
              .then(() => {
                resolve(true);
              })
              .catch(reject);
          };
          videoRef.current.onerror = reject;
        });
        
        setActive(true);
        setStatus('CONNECTING');
      }
    } catch (err) {
      
      // Fallback to basic settings
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: true 
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setActive(true);
          setStatus('CONNECTING');
        }
      } catch (fallbackErr) {
        alert("Camera access denied or not available. Please check camera permissions.");
      }
    }
  };

  const startActiveFrameScan = () => {
    // Get user ID from localStorage
    let userId = localStorage.getItem('userId');
    
    if (!userId) {
      const userStr = localStorage.getItem('visagetrack_user');
      if (userStr) {
        try {
          const user = JSON.parse(userStr);
          userId = user.id;
        } catch (e) {
          // Ignore
        }
      }
    }
    
    if (!userId) {
      alert("Please login first to use attendance tracking");
      return;
    }

    setStatus('IDLE');

    // Stop any existing polling
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
    }

    let frameCount = 0;

    // Start polling - send frames every 500ms
    pollingIntervalRef.current = setInterval(async () => {
      if (!videoRef.current || videoRef.current.readyState < 2 || !active) {
        return;
      }

      try {
        const canvas = canvasRef.current;
        const videoWidth = videoRef.current.videoWidth;
        const videoHeight = videoRef.current.videoHeight;
        
        if (videoWidth <= 0 || videoHeight <= 0) {
          return;
        }

        // Set canvas to match video
        canvas.width = 640;
        canvas.height = Math.round((640 / videoWidth) * videoHeight);
        
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        // Draw video frame
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        
        // Convert to base64 JPEG
        const frameData = canvas.toDataURL('image/jpeg', 0.85);

        // Send frame to backend for processing
        const response = await fetch('https://visage-api-aso3bjldka-uc.a.run.app/process-frame', {
          method: 'POST',
          headers: {
            'X-User-Id': userId!,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            frame: frameData,
            device_id: deviceId
          })
        });

        if (!response.ok) {
          return;
        }

        const result = await response.json();
        
        // Handle matched students
        if (result.matches && result.matches.length > 0) {
          setLastMatches(result.matches);
          setStatus('MATCHED');
          
          result.matches.forEach((match: any) => {
            const recordId = `${match.student_id}-${Date.now()}`;
            
            // Check if we already processed this recently
            if (recordId !== lastProcessedRef.current) {
              lastProcessedRef.current = recordId;
              
              const record = records.find(r => 
                String(r.id || r.studentId) === String(match.student_id)
              );

              const attendanceEntry: AttendanceEntry = {
                id: recordId,
                studentId: match.student_id,
                personName: record ? record.name : match.student_name,
                timestamp: Date.now(),
                confidence: match.confidence,
                status: 'PRESENT',
                sessionId: 'LIVE_SESSION',
                deviceId: deviceId
              };

              // Update local state
              setRecentDetections(prev => {
                const isDuplicate = prev.some(p => 
                  p.studentId === attendanceEntry.studentId && 
                  (attendanceEntry.timestamp - p.timestamp) < 5000
                );
                if (isDuplicate) return prev;
                return [attendanceEntry, ...prev].slice(0, 10);
              });

              // Trigger global sync
              onMarkAttendance(attendanceEntry);

              setTimeout(() => setStatus('IDLE'), 2000);
            }
          });
        } else {
          // No face matches detected - if camera is active but no matches, just wait
          // This is normal - face recognition is happening server-side
          setLastMatches([]);
        }
      } catch (error) {
        // Continue polling even on error
      }
    }, 500);

  };
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
    setActive(false);
    setStatus('IDLE');
    setLastMatches([]);
  };

  // Start active scan when component mounts or active changes
  useEffect(() => {
    if (active) {
      startActiveFrameScan();
    } else {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    }

    return () => {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
      }
    };
  }, [active, deviceId]);

  return (
    <div
      className="flex flex-col xl:flex-row gap-10 h-full animate-in fade-in duration-700"
      style={{ background: 'var(--bg-main)' }}
    >
      <div className="flex-[3] flex flex-col">
        {/* Node Status Bar */}
        <div
            className="p-6 rounded-[2.5rem] shadow-sm mb-6 flex items-center justify-between"
            style={{
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
            }}
          >
           <div className="flex items-center gap-5">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${status === 'MATCHED' ? 'bg-emerald-500 text-white' : 'bg-slate-950 text-white'}`}>
                 <i className={`fas ${status === 'MATCHED' ? 'fa-user-check' : status === 'CONNECTING' ? 'fa-spinner fa-spin' : 'fa-satellite-dish'} text-lg`}></i>
              </div>
              <div>
                 <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Active Infrastructure</p>
                 <span className="text-sm font-black text-slate-950 uppercase tracking-tight">
                   {status === 'CONNECTING' ? 'Syncing Node...' : active ? `${selectedDevice?.name || 'Local'} Sensor Online` : 'Awaiting Protocol Start'}
                 </span>
              </div>
           </div>
           {active && (
             <div className="flex items-center gap-3 bg-emerald-50 px-5 py-2.5 rounded-2xl border border-emerald-100">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                <span className="text-[9px] font-black text-emerald-700 uppercase tracking-[0.2em]">Processing {deviceId}</span>
             </div>
           )}
        </div>

        {/* Neural Viewport */}
        <div className="relative aspect-video bg-slate-900 rounded-[4rem] overflow-hidden border-[12px] border-white shadow-2xl">
          <video 
            ref={videoRef} 
            autoPlay 
            playsInline 
            muted 
            className={`w-full h-full object-cover scale-x-[-1] brightness-110 contrast-110 transition-opacity duration-1000 ${active ? 'opacity-100' : 'opacity-0'}`} 
          />
          
          {!active && (
            <div className="absolute inset-0 flex flex-col items-center justify-center space-y-8 bg-slate-900 z-10">
               <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center border border-white/10">
                  <i className="fas fa-video-slash text-white/20 text-3xl"></i>
               </div>
               <div className="text-center">
                  <p className="text-white text-lg font-black uppercase tracking-tighter">Biometric Sampling Pending</p>
                  <p className="text-white/30 text-[9px] font-black uppercase tracking-[0.4em] mt-2">Activate Node to start recognition</p>
               </div>
            </div>
          )}

          {/* Recognition Bounding Boxes */}
          {active && lastMatches.map((m, i) => {
            const left = 100 - ((m.bbox[2] / 640) * 100);
            const width = ((m.bbox[2] - m.bbox[0]) / 640) * 100;
            const top = (m.bbox[1] / 480) * 100;
            const height = ((m.bbox[3] - m.bbox[1]) / 480) * 100;

            return (
              <div 
                key={i} 
                className="absolute border-2 border-emerald-500 rounded-3xl shadow-[0_0_50px_rgba(16,185,129,0.4)] transition-all pointer-events-none z-20"
                style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
              >
                <div className="absolute -top-12 left-1/2 -translate-x-1/2 bg-slate-950 text-white text-[9px] font-black px-4 py-2 rounded-xl uppercase tracking-widest whitespace-nowrap shadow-2xl border border-white/10">
                  <span className="text-emerald-400 mr-2">●</span>
                    {records.find(r => String(r.id || r.studentId) === String(m.student_id))?.name || `Student ${m.student_id}`}
                </div>
              </div>
            );
          })}
          
          {active && <div className="scan-line opacity-20 pointer-events-none"></div>}
        </div>

        {/* Controls */}
        <div className="mt-8 flex justify-center gap-6">
           {!active ? (
             <button onClick={startCamera} className="bg-slate-950 text-white px-16 py-5 rounded-3xl font-black uppercase text-[11px] tracking-widest shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center gap-4">
                <i className="fas fa-play text-emerald-400"></i>
                Initialize Sensor Protocol
             </button>
           ) : (
             <button onClick={stopCamera} className="bg-white border border-slate-200 text-slate-500 px-16 py-5 rounded-3xl font-black uppercase text-[11px] tracking-widest shadow-sm hover:border-red-500 hover:text-red-500 active:scale-95 transition-all">
                <i className="fas fa-stop mr-3"></i> Terminate Stream
             </button>
           )}
        </div>
      </div>

      {/* Real-time Sidebar */}
      <div className="flex-1 min-w-[360px]">
        <div
            className="p-10 rounded-[3.5rem] shadow-sm h-full flex flex-col"
            style={{
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
            }}
          >
          <header className="mb-10 flex items-center justify-between">
            <div>
              <h3 className="text-xl font-black text-slate-950 uppercase tracking-tighter">Live Audit</h3>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Recognition Events</p>
            </div>
            <div className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center border border-slate-100">
               <i className="fas fa-history text-slate-950"></i>
            </div>
          </header>
          
          <div className="flex-1 space-y-4 overflow-y-auto no-scrollbar">
            {recentDetections.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 opacity-20 text-center">
                 <i className="fas fa-wifi text-4xl mb-6"></i>
                 <p className="text-[9px] font-black uppercase tracking-widest">Listening for Matches</p>
              </div>
            ) : (
              recentDetections.map((entry) => (
                <div key={entry.id} className="p-5 rounded-3xl bg-slate-50 border border-slate-200 animate-in slide-in-from-right-4 duration-500 group hover:border-slate-950 transition-all">
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-[8px] font-black text-emerald-600 uppercase tracking-widest">Match Confirmed</span>
                    <span className="text-[9px] font-black text-slate-400 uppercase">
                      {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                  </div>
                  <h4 className="text-xs font-black text-slate-950 uppercase tracking-tight">{entry.personName}</h4>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AttendanceTracker;
