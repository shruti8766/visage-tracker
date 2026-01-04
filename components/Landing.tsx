import React, { useState } from 'react';
import { ViewState } from '../types';

interface LandingProps {
  onLogin: () => void;
  onNavigate: (view: ViewState) => void;
}

const Landing: React.FC<LandingProps> = ({ onLogin, onNavigate }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white flex flex-col items-center selection:bg-slate-200 animate-in fade-in duration-700">
      {/* GLOBAL NAVBAR - Removed background box and border */}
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
          
          <div className="hidden lg:flex items-center gap-8 text-[12px] font-black uppercase tracking-widest text-slate-500">
            <button onClick={() => onNavigate(ViewState.LANDING)} className="text-slate-950 transition-colors">Home</button>
            <button onClick={() => onNavigate(ViewState.TECHNOLOGY)} className="hover:text-slate-950 transition-colors">Technology</button>
            <button onClick={() => onNavigate(ViewState.PRIVACY)} className="hover:text-slate-950 transition-colors">Privacy Architecture</button>
            <button onClick={() => onNavigate(ViewState.COMPLIANCE)} className="hover:text-slate-950 transition-colors">Compliance</button>
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={onLogin}
              className="hidden lg:block bg-slate-950 text-white px-7 py-3 rounded-full font-bold hover:bg-slate-800 transition-all text-[12px] uppercase tracking-widest shadow-sm"
            >
              Access Portal
            </button>
            <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="lg:hidden p-2 text-slate-950 flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-widest text-slate-600">Menu</span>
              <i className={`fas ${isMenuOpen ? 'fa-times' : 'fa-bars'} text-lg`}></i>
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {isMenuOpen && (
          <div className="lg:hidden bg-white/95 backdrop-blur-xl border-b border-slate-100 p-6 flex flex-col gap-6 animate-in slide-in-from-top-4">
            <button 
              onClick={() => { onLogin(); setIsMenuOpen(false); }}
              className="w-full bg-slate-950 text-white py-4 rounded-2xl font-black text-[12px] uppercase tracking-widest shadow-xl"
            >
              Access Portal
            </button>
            <div className="flex flex-col gap-5 text-[12px] font-black uppercase tracking-widest text-slate-600 pl-2">
                <button onClick={() => { onNavigate(ViewState.LANDING); setIsMenuOpen(false); }} className="text-slate-950 text-left">Home</button>
                <button onClick={() => { onNavigate(ViewState.TECHNOLOGY); setIsMenuOpen(false); }} className="hover:text-slate-950 text-left">Technology</button>
                <button onClick={() => { onNavigate(ViewState.PRIVACY); setIsMenuOpen(false); }} className="hover:text-slate-950 text-left">Privacy Architecture</button>
                <button onClick={() => { onNavigate(ViewState.COMPLIANCE); setIsMenuOpen(false); }} className="hover:text-slate-950 text-left">Compliance</button>
            </div>
          </div>
        )}
      </nav>

      {/* HERO SECTION */}
      <header className="w-full max-w-7xl px-6 pt-16 md:pt-24 pb-24 text-center flex flex-col items-center">
        <div className="inline-flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-slate-600 text-[11px] font-black uppercase tracking-[0.2em] mb-12 animate-in fade-in slide-in-from-top-4 duration-1000">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
          Enterprise Biometric Standard
        </div>
        
        <h1 className="text-6xl md:text-9xl font-[900] tracking-tighter text-neutral-gradient mb-10 leading-[0.85] animate-in fade-in slide-in-from-bottom-8 duration-1000">
          Intelligence at <br />
          the <span className="text-slate-300">Edge.</span>
        </h1>
        
        <p className="text-base md:text-xl text-slate-600 max-w-2xl mb-14 leading-relaxed font-semibold animate-in fade-in duration-1000 delay-300">
          Institution-grade face recognition designed for real-world environments. 
          VisageTrack operates reliably across classrooms, labs, entry points, and controlled institutional spaces.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 md:gap-6 animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-500">
          <button onClick={onLogin} className="group bg-slate-950 text-white px-10 md:px-12 py-4 md:py-5 rounded-2xl font-black text-[12px] uppercase tracking-widest transition-all flex items-center gap-4 hover:scale-[1.02] active:scale-95 shadow-xl shadow-slate-200">
            <i className="fab fa-google text-slate-400 group-hover:text-white transition-colors"></i> Initialize System
          </button>
          <button onClick={() => onNavigate(ViewState.TECHNOLOGY)} className="bg-white border border-slate-300 text-slate-700 px-10 md:px-12 py-4 md:py-5 rounded-2xl font-black text-[12px] uppercase tracking-widest transition-all hover:text-slate-950 hover:border-slate-500 shadow-sm">
            Explore Technology
          </button>
        </div>
      </header>

      {/* SUPPORTING STATEMENT */}
      <section className="w-full py-16 md:py-24 px-6 border-y border-slate-100 bg-slate-50/50">
        <div className="max-w-4xl mx-auto text-center">
           <p className="text-slate-600 font-bold text-xl md:text-3xl leading-relaxed">
             VisageTrack is built for environments where <span className="text-slate-950 font-black underline decoration-slate-300 underline-offset-8">accuracy, privacy, and operational clarity</span> matter.
           </p>
        </div>
      </section>

      {/* NODE HUB */}
      <section className="w-full py-24 md:py-40 px-6 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-10 mb-20 md:mb-24">
            <div className="max-w-2xl">
              <h2 className="text-[12px] font-black text-slate-500 uppercase tracking-[0.3em] mb-6 md:mb-8">System Topography</h2>
              <h3 className="text-3xl md:text-6xl font-black text-slate-950 uppercase tracking-tighter leading-tight">Unified Node Architecture</h3>
              <p className="text-slate-600 text-lg md:text-xl font-bold leading-relaxed mt-4 md:mt-6">
                VisageTrack doesn't just scale; it integrates. From personal devices to institutional gate networks, the same lightweight neural core powers every node.
              </p>
            </div>
            <div className="hidden lg:flex items-center gap-10 pb-2">
                <div className="flex flex-col items-center">
                    <span className="text-4xl font-black text-slate-950">1ms</span>
                    <span className="text-[11px] font-black text-slate-500 uppercase tracking-widest">Inference</span>
                </div>
                <div className="w-px h-12 bg-slate-100"></div>
                <div className="flex flex-col items-center">
                    <span className="text-4xl font-black text-slate-950">1k+</span>
                    <span className="text-[11px] font-black text-slate-500 uppercase tracking-widest">Nodes</span>
                </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
             {[
               { title: 'Edge Nodes', sub: 'Laptop & Mobile', desc: 'Plug-and-play enrollment and attendance on standard hardware.', icon: 'fa-laptop' },
               { title: 'Static Hubs', sub: 'Labs & Controlled', desc: 'Continuous monitoring for high-security areas with fixed sensors.', icon: 'fa-vials' },
               { title: 'Gate Arrays', sub: 'Entry Points', desc: 'Throughput-optimized verification for mass transit thoroughfares.', icon: 'fa-door-open' },
               { title: 'Mesh Network', sub: 'Enterprise Scale', desc: 'Synchronized campus deployments with unified dashboard control.', icon: 'fa-share-nodes' }
             ].map((item, i) => (
               <div key={i} className="p-8 md:p-10 rounded-[2.5rem] md:rounded-[3rem] bg-slate-50 border border-slate-200 group hover:bg-slate-950 hover:border-slate-900 transition-all duration-500">
                  <div className="w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl bg-white flex items-center justify-center mb-8 shadow-sm group-hover:bg-white/10 group-hover:scale-110 transition-all">
                     <i className={`fas ${item.icon} text-slate-950 group-hover:text-white`}></i>
                  </div>
                  <p className="text-[11px] font-black text-slate-500 uppercase tracking-widest mb-2 group-hover:text-slate-400">{item.sub}</p>
                  <h4 className="text-lg md:text-xl font-black text-slate-950 uppercase tracking-tighter mb-4 group-hover:text-white transition-colors">{item.title}</h4>
                  <p className="text-slate-600 text-[13px] font-bold leading-relaxed group-hover:text-slate-400 transition-colors">{item.desc}</p>
               </div>
             ))}
          </div>
        </div>
      </section>

      {/* ARCHITECTURE & ETHICS SECTION */}
      <section className="w-full py-24 md:py-32 px-6 border-t border-slate-100">
        <div className="max-w-7xl mx-auto">
            <div className="flex flex-col lg:flex-row items-start gap-12 lg:gap-32 mb-20 md:mb-32">
                <div className="lg:max-w-xl">
                    <h2 className="text-[12px] font-black text-slate-500 uppercase tracking-[0.3em] mb-6 md:mb-8">Architecture & Ethics</h2>
                    <h3 className="text-3xl md:text-5xl font-black text-slate-950 uppercase tracking-tighter leading-tight">Foundational principles built for trust and operational clarity.</h3>
                </div>
                <div className="w-full grid grid-cols-2 lg:grid-cols-2 gap-3 md:gap-4">
                    {['Local Focus', 'Encryption', 'Audit Trails', 'Zero Persistence'].map((tag) => (
                      <div key={tag} className="p-6 md:p-10 rounded-[1.5rem] md:rounded-[2.5rem] bg-slate-50 border border-slate-200 flex flex-col items-center justify-center text-center group hover:bg-slate-950 transition-all duration-500">
                         <div className="w-8 h-8 md:w-10 md:h-10 rounded-lg md:rounded-xl bg-white flex items-center justify-center mb-4 shadow-sm group-hover:bg-white/10 transition-colors">
                            <i className="fas fa-check text-xs text-slate-950 group-hover:text-white"></i>
                         </div>
                         <span className="text-[12px] font-black text-slate-950 uppercase tracking-widest group-hover:text-white">{tag}</span>
                      </div>
                    ))}
                </div>
            </div>

            {/* FEATURE CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
                <div onClick={() => onNavigate(ViewState.TECHNOLOGY)} className="p-10 md:p-12 rounded-[2.5rem] md:rounded-[3.5rem] bg-white border border-slate-200 shadow-sm group hover:border-slate-950 transition-all cursor-pointer">
                    <h3 className="text-lg md:text-xl font-black text-slate-950 uppercase tracking-tighter mb-4">Technology</h3>
                    <p className="text-slate-600 text-sm font-bold mb-8 leading-relaxed">Face recognition engineered for real-time institutional workflows using numerical face embeddings.</p>
                    <span className="text-[11px] font-black uppercase tracking-widest text-slate-950 group-hover:translate-x-2 transition-transform inline-flex items-center gap-3">Learn More <i className="fas fa-arrow-right"></i></span>
                </div>
                <div onClick={() => onNavigate(ViewState.PRIVACY)} className="p-10 md:p-12 rounded-[2.5rem] md:rounded-[3.5rem] bg-white border border-slate-200 shadow-sm group hover:border-slate-950 transition-all cursor-pointer">
                    <h3 className="text-lg md:text-xl font-black text-slate-950 uppercase tracking-tighter mb-4">Privacy</h3>
                    <p className="text-slate-600 text-sm font-bold mb-8 leading-relaxed">Privacy-first by design. Limits biometric data usage strictly to operational needs like attendance.</p>
                    <span className="text-[11px] font-black uppercase tracking-widest text-slate-950 group-hover:translate-x-2 transition-transform inline-flex items-center gap-3">Learn More <i className="fas fa-arrow-right"></i></span>
                </div>
                <div onClick={() => onNavigate(ViewState.COMPLIANCE)} className="p-10 md:p-12 rounded-[2.5rem] md:rounded-[3.5rem] bg-white border border-slate-200 shadow-sm group hover:border-slate-950 transition-all cursor-pointer">
                    <h3 className="text-lg md:text-xl font-black text-slate-950 uppercase tracking-tighter mb-4">Compliance</h3>
                    <p className="text-slate-600 text-sm font-bold mb-8 leading-relaxed">Built to support institutional governance and accountability with immutable audit expectations.</p>
                    <span className="text-[11px] font-black uppercase tracking-widest text-slate-950 group-hover:translate-x-2 transition-transform inline-flex items-center gap-3">Learn More <i className="fas fa-arrow-right"></i></span>
                </div>
            </div>
        </div>
      </section>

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
                    <p className="text-[12px] font-black text-slate-400 uppercase tracking-widest leading-relaxed">
                        Institution-grade face recognition for academic and administrative environments.
                    </p>
                </div>

                <div className="flex flex-wrap gap-12 md:gap-24">
                    <div className="flex flex-col gap-5">
                        <span className="text-[11px] font-black text-slate-500 uppercase tracking-[0.2em]">Architecture</span>
                        <div className="flex flex-col gap-4 text-[12px] font-black uppercase tracking-widest text-slate-400">
                            <button onClick={() => onNavigate(ViewState.LANDING)} className="hover:text-white transition-colors text-left">Home</button>
                            <button onClick={() => onNavigate(ViewState.TECHNOLOGY)} className="hover:text-white transition-colors text-left">Technology</button>
                            <button onClick={() => onNavigate(ViewState.PRIVACY)} className="hover:text-white transition-colors text-left">Privacy</button>
                            <button onClick={() => onNavigate(ViewState.COMPLIANCE)} className="hover:text-white transition-colors text-left">Compliance</button>
                        </div>
                    </div>
                    <div className="flex flex-col gap-5">
                        <span className="text-[11px] font-black text-slate-500 uppercase tracking-[0.2em]">Portal</span>
                        <div className="flex flex-col gap-4 text-[12px] font-black uppercase tracking-widest text-slate-400">
                            <button onClick={onLogin} className="hover:text-white transition-colors text-left">Access Portal</button>
                        </div>
                    </div>
                </div>
            </div>

            <div className="pt-10 border-t border-white/5 flex flex-col sm:flex-row justify-between items-center gap-6">
                <p className="text-[11px] font-black text-slate-500 uppercase tracking-[0.3em]">© VisageTrack Biometric Protocol.</p>
                <div className="flex gap-8 text-[11px] font-black text-slate-500 uppercase tracking-widest">
                    <span>Edge Native</span>
                    <span>Institutional Standard</span>
                </div>
            </div>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
