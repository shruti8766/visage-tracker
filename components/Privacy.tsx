import React, { useState } from 'react';
import { ViewState } from '../types';

interface PageProps {
  onLogin: () => void;
  onNavigate: (view: ViewState) => void;
}

const Privacy: React.FC<PageProps> = ({ onLogin, onNavigate }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white flex flex-col items-center animate-in fade-in duration-700 selection:bg-slate-900 selection:text-white">
      {/* GLOBAL NAVBAR - Removed background box */}
      <nav className="w-full sticky top-0 bg-white/10 backdrop-blur-xl z-[100]">
        <div className="max-w-7xl mx-auto px-6 h-20 flex justify-between items-center">
          <div className="flex items-center gap-3 cursor-pointer shrink-0" onClick={() => onNavigate(ViewState.LANDING)}>
            <div className="w-11 h-11 flex items-center justify-center overflow-hidden">
              <img src="logo.png" className="w-full h-full object-contain p-2" alt="VisageTrack" />
            </div>
            <span className="text-lg font-black tracking-tighter bg-gradient-to-r from-slate-900 to-slate-600 bg-clip-text text-transparent">
              VisageTrack
            </span>
          </div>
          
          <div className="hidden lg:flex items-center gap-8 text-[12px] font-black uppercase tracking-widest text-slate-500">
            <button onClick={() => onNavigate(ViewState.LANDING)} className="hover:text-slate-950 transition-colors">Home</button>
            <button onClick={() => onNavigate(ViewState.TECHNOLOGY)} className="hover:text-slate-950 transition-colors">Technology</button>
            <button onClick={() => onNavigate(ViewState.PRIVACY)} className="text-slate-950 transition-colors">Privacy Architecture</button>
            <button onClick={() => onNavigate(ViewState.COMPLIANCE)} className="hover:text-slate-950 transition-colors">Compliance</button>
          </div>

          <div className="flex items-center gap-4">
            <button onClick={onLogin} className="hidden lg:block bg-slate-950 text-white px-7 py-3 rounded-full font-bold hover:bg-slate-800 transition-all text-[12px] uppercase tracking-widest shadow-sm">Access Portal</button>
            <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="lg:hidden p-2 text-slate-950 flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-widest text-slate-600">Menu</span>
              <i className={`fas ${isMenuOpen ? 'fa-times' : 'fa-bars'} text-lg`}></i>
            </button>
          </div>
        </div>
        {isMenuOpen && (
          <div className="lg:hidden bg-white/95 backdrop-blur-xl border-b border-slate-100 p-6 flex flex-col gap-6 animate-in slide-in-from-top-4">
            <button onClick={() => { onLogin(); setIsMenuOpen(false); }} className="w-full bg-slate-950 text-white py-4 rounded-2xl font-black text-[12px] uppercase tracking-widest shadow-xl">Access Portal</button>
            <div className="flex flex-col gap-5 text-[12px] font-black uppercase tracking-widest text-slate-600 pl-2">
                <button onClick={() => { onNavigate(ViewState.LANDING); setIsMenuOpen(false); }} className="hover:text-slate-950 text-left">Home</button>
                <button onClick={() => { onNavigate(ViewState.TECHNOLOGY); setIsMenuOpen(false); }} className="hover:text-slate-950 text-left">Technology</button>
                <button onClick={() => { onNavigate(ViewState.PRIVACY); setIsMenuOpen(false); }} className="text-slate-950 text-left">Privacy Architecture</button>
                <button onClick={() => { onNavigate(ViewState.COMPLIANCE); setIsMenuOpen(false); }} className="hover:text-slate-950 text-left">Compliance</button>
            </div>
          </div>
        )}
      </nav>

      <main className="w-full max-w-6xl px-6 py-20 flex flex-col">
        <header className="mb-24 text-center">
          <div className="inline-flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-[11px] font-black text-slate-600 uppercase tracking-[0.2em] mb-8">
            <i className="fas fa-shield-halved text-slate-400"></i>
            Ethical Biometric Standard
          </div>
          <h1 className="text-5xl md:text-8xl font-black text-slate-950 mb-8 uppercase tracking-tighter leading-tight">Privacy Architecture</h1>
          <p className="text-slate-600 text-xl font-bold max-w-3xl mx-auto leading-relaxed">
            VisageTrack is built with privacy-first principles, ensuring that biometric operations are transparent and controlled.
          </p>
        </header>

        {/* Section 1: The Core Infrastructure */}
        <section className="mb-32">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="p-12 lg:p-20 bg-slate-950 rounded-[4rem] text-white flex flex-col justify-between h-full shadow-2xl">
              <div>
                <h4 className="text-[12px] font-black text-slate-500 uppercase tracking-[0.4em] mb-12">Localized Data Handling</h4>
                <h3 style={{color: 'white'}} className="text-4xl md:text-5xl font-black mb-10 uppercase tracking-tighter leading-tight drop-shadow-lg !text-white">SAFE & TRUE: <br/>Edge-First Processing</h3>
                <p className="text-slate-400 text-lg leading-relaxed mb-12 font-bold">
                  VisageTrack is designed to operate within a local environment. All biometric records and logs remain within the system’s own database.
                </p>
              </div>
              <div className="flex items-center gap-5 p-7 rounded-3xl bg-white/5 border border-white/10 mt-auto">
                <i className="fas fa-server text-white/40 text-xl"></i>
                <span className="text-[12px] font-black uppercase tracking-widest text-white/70">No Mandatory Cloud Dependency</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-8">
              <div className="p-12 bg-white border border-slate-300 rounded-[3.5rem] shadow-sm group hover:border-slate-950 transition-all duration-500">
                <div className="flex items-center gap-5 mb-8">
                  <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center border border-slate-100 group-hover:bg-slate-950 transition-colors">
                    <i className="fas fa-ban text-slate-500 group-hover:text-white"></i>
                  </div>
                  <h4 className="text-xl font-black text-slate-950 uppercase tracking-tighter">No Continuous Tracking</h4>
                </div>
                <p className="text-slate-600 text-base leading-relaxed font-bold">
                  The system performs identity verification only during active scanning sessions initiated by the system.
                </p>
              </div>
              <div className="p-12 bg-white border border-slate-300 rounded-[3.5rem] shadow-sm group hover:border-slate-950 transition-all duration-500">
                <div className="flex items-center gap-5 mb-8">
                  <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center border border-slate-100 group-hover:bg-slate-950 transition-colors">
                    <i className="fas fa-lock-open text-slate-500 group-hover:text-white"></i>
                  </div>
                  <h4 className="text-xl font-black text-slate-950 uppercase tracking-tighter">No External Sharing</h4>
                </div>
                <p className="text-slate-600 text-base leading-relaxed font-bold">
                  VisageTrack does not transmit biometric data to third-party services by default.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Human-Centric Logic */}
        <section className="mb-32">
          <div className="flex flex-col lg:flex-row gap-16 lg:gap-32 items-center">
            <div className="flex-1 order-2 lg:order-1">
               <div className="space-y-16">
                  {[
                    { title: "Purpose-Limited Processing", desc: "Face recognition is strictly limited to predefined purposes such as attendance or identity verification." },
                    { title: "Explicit Human Oversight", desc: "Administrative users retain full oversight. Automated decisions are always subject to correction or review." },
                    { title: "Confidence Transparency", desc: "System confidence scores are displayed during verification to ensure administrators understand system behavior." }
                  ].map((item, i) => (
                    <div key={i} className="relative pl-16">
                      <div className="absolute left-0 top-0 w-12 h-12 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-950 text-[13px] font-black">{i + 1}</div>
                      <h5 className="text-2xl font-black text-slate-950 uppercase tracking-tighter mb-4">{item.title}</h5>
                      <p className="text-slate-600 text-base leading-relaxed font-bold max-w-prose">
                        {item.desc}
                      </p>
                    </div>
                  ))}
               </div>
            </div>
            <div className="w-full lg:max-w-md order-1 lg:order-2 bg-slate-50 p-16 rounded-[4rem] border border-slate-200 text-center shadow-inner">
               <div className="w-24 h-24 bg-white rounded-3xl mx-auto mb-12 flex items-center justify-center shadow-xl border border-slate-100">
                  <i className="fas fa-hand-holding-heart text-4xl text-slate-950"></i>
               </div>
               <h3 className="text-2xl font-black text-slate-950 uppercase tracking-tighter mb-8">Ethical Governance</h3>
               <p className="text-slate-600 text-base leading-relaxed font-bold">
                 We believe technology should serve institutions. Our "Human-in-the-Loop" architecture ensures that accountability always rests with people.
               </p>
            </div>
          </div>
        </section>

        {/* Closing Disclaimer Card */}
        <section className="p-12 md:p-16 border-2 border-dashed border-slate-300 rounded-[3rem] text-center mb-24 bg-white">
          <p className="text-[12px] font-black text-slate-500 uppercase tracking-[0.4em] mb-8">Regulatory Compliance</p>
          <p className="text-slate-600 text-base max-w-2xl mx-auto leading-relaxed font-bold">
            Privacy is a shared responsibility. VisageTrack provides the technical architecture for privacy-first biometric management.
          </p>
        </section>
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

export default Privacy;
