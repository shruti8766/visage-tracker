import React, { useState } from 'react';
import { ViewState } from '../types';

interface PageProps {
  onLogin: () => void;
  onNavigate: (view: ViewState) => void;
}

const Technology: React.FC<PageProps> = ({ onLogin, onNavigate }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white flex flex-col items-center animate-in fade-in duration-700">
      {/* GLOBAL NAVBAR - Removed background box */}
      <nav className="w-full sticky top-0 bg-white/10 backdrop-blur-xl z-[100]">
        <div className="max-w-7xl mx-auto px-6 h-20 flex justify-between items-center">
          <div className="flex items-center gap-3 cursor-pointer shrink-0" onClick={() => onNavigate(ViewState.LANDING)}>
            <div className="w-11 h-11  flex items-center justify-center  overflow-hidden">
              <img src="logo.png" className="w-full h-full object-contain p-2" alt="VisageTrack" />
            </div>
            <span className="text-lg font-black tracking-tighter bg-gradient-to-r from-slate-900 to-slate-600 bg-clip-text text-transparent">
              VisageTrack
            </span>
          </div>
          
          <div className="hidden lg:flex items-center gap-8 text-[12px] font-black uppercase tracking-widest text-slate-600">
            <button onClick={() => onNavigate(ViewState.LANDING)} className="hover:text-slate-950 transition-colors">Home</button>
            <button onClick={() => onNavigate(ViewState.TECHNOLOGY)} className="text-slate-950 transition-colors">Technology</button>
            <button onClick={() => onNavigate(ViewState.PRIVACY)} className="hover:text-slate-950 transition-colors">Privacy Architecture</button>
            <button onClick={() => onNavigate(ViewState.COMPLIANCE)} className="hover:text-slate-950 transition-colors">Compliance</button>
          </div>

          <div className="flex items-center gap-4">
            <button onClick={onLogin} className="hidden lg:block bg-slate-950 text-white px-7 py-3 rounded-full font-bold hover:bg-slate-800 transition-all text-[12px] uppercase tracking-widest shadow-sm">Access Portal</button>
            <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="lg:hidden p-2 text-slate-950 flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-widest text-slate-700">Menu</span>
              <i className={`fas ${isMenuOpen ? 'fa-times' : 'fa-bars'} text-lg`}></i>
            </button>
          </div>
        </div>
        {isMenuOpen && (
          <div className="lg:hidden bg-white/95 backdrop-blur-xl border-b border-slate-100 p-6 flex flex-col gap-6 animate-in slide-in-from-top-4">
            <button onClick={() => { onLogin(); setIsMenuOpen(false); }} className="w-full bg-slate-950 text-white py-4 rounded-2xl font-black text-[12px] uppercase tracking-widest shadow-xl">Access Portal</button>
            <div className="flex flex-col gap-5 text-[12px] font-black uppercase tracking-widest text-slate-700 pl-2">
                <button onClick={() => { onNavigate(ViewState.LANDING); setIsMenuOpen(false); }} className="hover:text-slate-950 text-left">Home</button>
                <button onClick={() => { onNavigate(ViewState.TECHNOLOGY); setIsMenuOpen(false); }} className="text-slate-950 text-left">Technology</button>
                <button onClick={() => { onNavigate(ViewState.PRIVACY); setIsMenuOpen(false); }} className="hover:text-slate-950 text-left">Privacy Architecture</button>
                <button onClick={() => { onNavigate(ViewState.COMPLIANCE); setIsMenuOpen(false); }} className="hover:text-slate-950 text-left">Compliance</button>
            </div>
          </div>
        )}
      </nav>

      <main className="w-full flex justify-center">
        <div className="w-full max-w-5xl px-6 py-20 flex flex-col">
        <header className="mb-24 text-center">
          <h1 className="text-5xl md:text-8xl font-black text-slate-950 mb-8 uppercase tracking-tighter leading-tight">Technology</h1>
          <p className="text-slate-800 text-xl font-bold max-w-3xl mx-auto leading-relaxed">
            VisageTrack is a face-recognition-based attendance system designed for controlled institutional environments. Our system focuses on automation, reliability, and local processing.
          </p>
        </header>

        <section className="mb-32">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-start">
            <div className="max-w-prose">
              <h2 className="text-[13px] font-black text-slate-600 uppercase tracking-[0.3em] mb-8">System Overview</h2>
              <h3 className="text-3xl font-black text-slate-950 mb-6 leading-tight uppercase tracking-tighter">Straightforward Neural Pipeline</h3>
              <p className="text-slate-800 mb-10 leading-relaxed font-bold text-base">
                We've optimized the capture-to-log sequence to ensure zero friction for the end user while maintaining high integrity records.
              </p>
              <div className="space-y-6">
                {[
                  "Camera captures a live video stream",
                  "Faces are detected in real time",
                  "Facial features are converted into numerical representations",
                  "The system matches representations with registered identities",
                  "Attendance is marked and logged securely"
                ].map((step, i) => (
                  <div key={i} className="flex gap-6 items-start">
                    <span className="shrink-0 w-8 h-8 rounded-full bg-slate-950 border border-slate-950 flex items-center justify-center text-[12px] font-black text-white">{i + 1}</span>
                    <span className="text-[16px] font-bold text-slate-900 leading-relaxed">{step}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-slate-50 p-12 lg:p-16 rounded-[4rem] border border-slate-200 shadow-sm sticky top-32">
               <div className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center mb-8 shadow-sm border border-slate-200">
                  <img src="logo.png" className="w-full h-full object-contain p-3" alt="Tech" />
               </div>
               <h4 className="text-2xl font-black text-slate-950 mb-6 uppercase tracking-tighter">Face Recognition Approach</h4>
               <p className="text-slate-900 text-base leading-relaxed mb-10 font-bold">
                 Instead of storing facial images, VisageTrack works with face embeddings—numerical vectors that represent facial features.
               </p>
               <ul className="space-y-5">
                 <li className="flex items-center gap-4 text-xs font-black text-slate-800 uppercase tracking-widest"><i className="fas fa-check text-emerald-600"></i> Reduced Sensitive Data</li>
                 <li className="flex items-center gap-4 text-xs font-black text-slate-800 uppercase tracking-widest"><i className="fas fa-check text-emerald-600"></i> High Throughput Speed</li>
                 <li className="flex items-center gap-4 text-xs font-black text-slate-800 uppercase tracking-widest"><i className="fas fa-check text-emerald-600"></i> Dynamic Matching</li>
               </ul>
            </div>
          </div>
        </section>

        {/* INFOGRAPHIC SECTION */}
        <section className="mb-32 py-16 bg-slate-950 rounded-[4rem] px-8 md:px-12 text-white overflow-hidden relative">
            <div className="max-w-6xl mx-auto relative z-10">
                <header className="mb-12 text-center">
                    <h2 style={{color: 'white'}} className="text-xs md:text-sm font-black uppercase tracking-[0.4em] mb-4 drop-shadow-lg !text-white">Neural Architecture & Signal Flow</h2>
                    <h3 style={{color: 'white'}} className="text-3xl md:text-4xl font-black uppercase tracking-tighter mb-4 drop-shadow-lg !text-white">The Vectorization Standard</h3>
                    <p className="text-slate-200 text-base font-bold max-w-2xl mx-auto leading-relaxed opacity-90">
                        Visualizing how raw light data is transformed into secure, immutable mathematical identities without persisting pixel data.
                    </p>
                </header>

                <div className="bg-white/5 border border-white/10 rounded-[3rem] p-3 md:p-6 mb-10 shadow-2xl relative">
                    <img 
                        src="info.png" 
                        alt="Technical Infographic" 
                        className="w-full h-auto rounded-[2rem] filter brightness-110 contrast-125"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/20 to-transparent pointer-events-none rounded-[3rem]"></div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {[
                        { title: 'Ingestion', desc: 'Raw camera pixels are processed in memory and never written to disk.' },
                        { title: 'Vectorization', desc: 'Facial landmarks map to a 512-dimensional numerical embedding.' },
                        { title: 'Verification', desc: 'Cosine similarity matching against local vector database for instant ID.' }
                    ].map((item, i) => (
                        <div key={i} className="space-y-3">
                            <h4 className="text-white font-black uppercase tracking-tighter text-lg">{item.title}</h4>
                            <p className="text-slate-300 text-xs font-bold leading-relaxed opacity-80">{item.desc}</p>
                        </div>
                    ))}
                </div>
            </div>
            <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/5 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2"></div>
            <div className="absolute bottom-0 left-0 w-64 h-64 bg-white/5 rounded-full blur-[80px] translate-y-1/2 -translate-x-1/4"></div>
        </section>

        <section className="mb-32 grid grid-cols-1 md:grid-cols-2 gap-20">
            <div>
              <h4 className="text-[13px] font-black text-slate-600 uppercase tracking-[0.3em] mb-8">Hardware Compatibility</h4>
              <p className="text-slate-900 leading-relaxed mb-10 font-bold text-base">
                VisageTrack is designed to work with multiple camera configurations, allowing for high adaptability across various institutional sites.
              </p>
              <div className="grid grid-cols-2 gap-4">
                {['Laptop Webcams', 'Mobile Sensors', 'USB Externals', 'Gate Cameras'].map(item => (
                  <div key={item} className="p-8 bg-white border border-slate-300 rounded-[2rem] text-center shadow-sm hover:border-slate-950 transition-colors">
                    <span className="text-xs font-black text-slate-950 uppercase tracking-widest">{item}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex flex-col justify-center">
              <h4 className="text-[13px] font-black text-slate-600 uppercase tracking-[0.3em] mb-8">Real-Time Processing</h4>
              <p className="text-slate-900 leading-relaxed font-bold text-base">
                The system uses real-time communication mechanisms to update the dashboard instantly. Live attendance, activity logs, and camera status updates are reflected without delay.
              </p>
            </div>
        </section>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="w-full py-12 md:py-16 bg-slate-950 text-white rounded-t-[2.5rem] md:rounded-t-[4rem] mt-auto">
        <div className="max-w-7xl mx-auto px-6 md:px-8">
            <div className="flex flex-col md:flex-row justify-between items-start gap-12 md:gap-16 mb-12 md:mb-16">
                <div className="max-w-xs">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="w-7 h-7 bg-white rounded-lg flex items-center justify-center overflow-hidden">
                            <img src="logo.png" className="w-full h-full object-contain p-1.5" alt="VisageTrack" />
                        </div>
                        <span className="font-black text-white text-xl uppercase tracking-tighter">VisageTrack</span>
                    </div>
                    <p className="text-xs font-black text-slate-300 uppercase tracking-widest leading-relaxed">
                        Institution-grade face recognition for academic and administrative environments.
                    </p>
                </div>

                <div className="flex flex-wrap gap-12 md:gap-24">
                    <div className="flex flex-col gap-5">
                        <span className="text-xs font-black text-slate-500 uppercase tracking-[0.2em]">Architecture</span>
                        <div className="flex flex-col gap-4 text-xs font-black uppercase tracking-widest text-slate-400">
                            <button onClick={() => onNavigate(ViewState.LANDING)} className="hover:text-white transition-colors text-left">Home</button>
                            <button onClick={() => onNavigate(ViewState.TECHNOLOGY)} className="hover:text-white transition-colors text-left">Technology</button>
                            <button onClick={() => onNavigate(ViewState.PRIVACY)} className="hover:text-white transition-colors text-left">Privacy</button>
                            <button onClick={() => onNavigate(ViewState.COMPLIANCE)} className="hover:text-white transition-colors text-left">Compliance</button>
                        </div>
                    </div>
                    <div className="flex flex-col gap-5">
                        <span className="text-xs font-black text-slate-500 uppercase tracking-[0.2em]">Portal</span>
                        <div className="flex flex-col gap-4 text-xs font-black uppercase tracking-widest text-slate-400">
                            <button onClick={onLogin} className="hover:text-white transition-colors text-left">Access Portal</button>
                        </div>
                    </div>
                </div>
            </div>

            <div className="pt-10 border-t border-white/5 flex flex-col sm:flex-row justify-between items-center gap-6">
                <p className="text-xs font-black text-slate-400 uppercase tracking-[0.3em]">© VisageTrack Biometric Protocol.</p>
                <div className="flex gap-8 text-xs font-black text-slate-400 uppercase tracking-widest">
                    <span>Edge Native</span>
                    <span>Institutional Standard</span>
                </div>
            </div>
        </div>
      </footer>
    </div>
  );
};

export default Technology;
