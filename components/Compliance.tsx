import React, { useState } from 'react';
import { ViewState } from '../types';

interface PageProps {
  onLogin: () => void;
  onNavigate: (view: ViewState) => void;
}

const Compliance: React.FC<PageProps> = ({ onLogin, onNavigate }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white flex flex-col items-center animate-in fade-in duration-700 selection:bg-slate-900 selection:text-white">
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
          
          <div className="hidden lg:flex items-center gap-8 text-[12px] font-black uppercase tracking-widest text-slate-500">
            <button onClick={() => onNavigate(ViewState.LANDING)} className="hover:text-slate-950 transition-colors">Home</button>
            <button onClick={() => onNavigate(ViewState.TECHNOLOGY)} className="hover:text-slate-950 transition-colors">Technology</button>
            <button onClick={() => onNavigate(ViewState.PRIVACY)} className="hover:text-slate-950 transition-colors">Privacy Architecture</button>
            <button onClick={() => onNavigate(ViewState.COMPLIANCE)} className="text-slate-950 transition-colors">Compliance</button>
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
                <button onClick={() => { onNavigate(ViewState.PRIVACY); setIsMenuOpen(false); }} className="hover:text-slate-950 text-left">Privacy Architecture</button>
                <button onClick={() => { onNavigate(ViewState.COMPLIANCE); setIsMenuOpen(false); }} className="hover:text-slate-950 text-left">Compliance</button>
            </div>
          </div>
        )}
      </nav>

      <main className="w-full max-w-6xl px-6 py-20 flex flex-col">
        <header className="mb-24 text-center">
          <h1 className="text-5xl md:text-8xl font-black text-slate-950 mb-8 uppercase tracking-tighter leading-tight">Compliance <br/>Framework</h1>
          <p className="text-slate-600 text-xl font-bold max-w-3xl mx-auto leading-relaxed">
            VisageTrack aligns with common data protection and governance principles typically expected in academic and institutional systems.
          </p>
        </header>

        {/* Core Principles Grid */}
        <section className="mb-32">
          <h2 className="text-[12px] font-black text-slate-500 uppercase tracking-[0.4em] mb-12 text-center">Core Principles</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { title: 'Purpose Limitation', desc: 'Data is used strictly for attendance and identity verification.', icon: 'fa-bullseye' },
              { title: 'Data Minimization', desc: 'No unnecessary personal or visual data is stored. Facial images are not retained.', icon: 'fa-compress' },
              { title: 'Access Control', desc: 'Administrative features are restricted by role, ensuring responsible system use.', icon: 'fa-user-shield' },
              { title: 'Auditability', desc: 'Significant system actions are recorded for review and traceability.', icon: 'fa-list-check' }
            ].map(item => (
              <div key={item.title} className="p-10 bg-white border border-slate-300 rounded-[2.5rem] shadow-sm group hover:border-slate-950 transition-all">
                <div className="w-12 h-12 rounded-2xl bg-slate-50 group-hover:bg-slate-950 border border-slate-100 flex items-center justify-center mb-8 transition-colors">
                  <i className={`fas ${item.icon} text-slate-500 group-hover:text-white`}></i>
                </div>
                <h4 className="text-lg font-black text-slate-950 mb-4 uppercase tracking-tighter">{item.title}</h4>
                <p className="text-[13px] text-slate-600 font-bold leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Role Separation & Accountability */}
        <section className="mb-32">
          <div className="bg-slate-950 rounded-[4rem] overflow-hidden shadow-2xl text-white">
            <div className="grid grid-cols-1 lg:grid-cols-2">
              <div className="p-12 lg:p-20 border-b lg:border-b-0 lg:border-r border-white/10">
                <h3 style={{color: 'white'}} className="text-4xl md:text-5xl font-black uppercase tracking-tighter mb-10 leading-tight drop-shadow-lg !text-white">Role Separation & Accountability</h3>
                <p className="text-slate-400 text-lg leading-relaxed mb-12 font-bold">
                  VisageTrack separates operational access from administrative control. Restricted to authorized roles, ensuring accountability.
                </p>
                <div className="space-y-6">
                  <div className="flex items-center gap-5 p-7 rounded-3xl bg-white/5 border border-white/10">
                    <i className="fas fa-camera text-slate-500 text-xl"></i>
                    <span className="text-[12px] font-black uppercase tracking-widest text-slate-400">Operator Access</span>
                  </div>
                  <div className="flex items-center gap-5 p-7 rounded-3xl bg-white/10 border border-emerald-500/30 text-emerald-400 shadow-xl shadow-emerald-500/5">
                    <i className="fas fa-user-gear text-emerald-500 text-xl"></i>
                    <span className="text-[12px] font-black uppercase tracking-widest">Admin Control</span>
                  </div>
                </div>
              </div>
              <div className="p-12 lg:p-20 bg-gradient-to-br from-slate-900 to-slate-950 flex flex-col justify-center">
                <h3 style={{color: 'white'}} className="text-4xl md:text-5xl font-black uppercase tracking-tighter mb-10 leading-tight drop-shadow-lg !text-white">Verifiable Activity</h3>
                <p className="text-slate-400 text-lg leading-relaxed mb-12 font-bold">
                  Significant interactions—including verification events and administrative actions—are recorded with timestamps.
                </p>
                <div className="grid grid-cols-2 gap-6">
                   <div className="p-7 rounded-3xl bg-white/5 border border-white/5 text-center flex items-center justify-center">
                      <span className="text-[12px] font-black text-white uppercase tracking-widest">READ-ONLY AUDIT</span>
                   </div>
                   <div className="p-7 rounded-3xl bg-white/5 border border-white/5 text-center flex items-center justify-center">
                      <span className="text-[12px] font-black text-white uppercase tracking-widest">DATA EXPORT</span>
                   </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Disclaimer Card */}
        <section className="p-12 border-2 border-dashed border-slate-300 rounded-[3rem] text-center mb-24 bg-white">
           <p className="text-slate-600 text-base max-w-2xl mx-auto leading-relaxed font-bold">
             Final compliance depends on how the system is deployed and governed. VisageTrack provides the technical foundation.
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

export default Compliance;
