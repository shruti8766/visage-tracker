import React, { useState } from 'react';
import { User, ViewState } from '../types';

interface SidebarProps {
  user: User | null;
  currentView: ViewState;
  setView: (view: ViewState) => void;
  onLogout: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ user, currentView, setView, onLogout }) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const menuItems = [
    { view: ViewState.DASHBOARD, icon: 'fa-chart-pie', label: 'Intelligence' },
    { view: ViewState.STUDENTS, icon: 'fa-users-gear', label: 'Identities' },
    { view: ViewState.REGISTER, icon: 'fa-id-card', label: 'Enrollment' },
    { view: ViewState.ATTENDANCE, icon: 'fa-video', label: 'Active Scan' },
    { view: ViewState.DEVICES, icon: 'fa-camera-rotate', label: 'Devices' },
    { view: ViewState.HISTORY, icon: 'fa-calendar-days', label: 'Audit Logs' },
    { view: ViewState.PROFILE, icon: 'fa-shield-halved', label: 'Settings' },
  ];

  if (!user) {
    return (
      <div className="h-full w-72 bg-slate-950 border-r border-white/5" />
    );
  }


  return (
    <div className={`h-full flex flex-col p-2 md:p-3 transition-all duration-500 ease-in-out shrink-0 relative z-[100] ${isCollapsed ? 'w-24 md:w-28' : 'w-72 md:w-80'}`}>
      {/* Absolute Toggle Button */}
      <button 
        onClick={() => setIsCollapsed(!isCollapsed)}
        // className="absolute -right-2 top-14 w-11 h-11 bg-slate-900 dark:bg-emerald-600 text-white rounded-full flex items-center justify-center shadow-[0_10px_30px_rgba(0,0,0,0.3)] hover:scale-110 active:scale-90 transition-all z-[200] border-[5px] border-slate-50 dark:border-slate-950"
        className="absolute -right-1 top-14 w-9 h-9 rounded-full flex items-center justify-center shadow-[0_10px_30px_rgba(0,0,0,0.3)] hover:scale-110 active:scale-90 transition-all z-[200] border-[5px]"
          style={{
            background: 'var(--sidebar-active-bg)',
            color: 'var(--bg-main)',
            borderColor: 'var(--card-bg)',
          }}

        aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        <i className={`fas ${isCollapsed ? 'fa-chevron-right' : 'fa-chevron-left'} text-[10px]`}></i>
      </button>

      {/* Intentionally Dark Aside */}
      {/* <aside className="h-full bg-slate-950 border border-white/5 flex flex-col z-20 rounded-[2.5rem] shadow-2xl overflow-hidden"> */}
      <aside
          className="h-full flex flex-col z-20 rounded-[2.5rem] shadow-2xl overflow-hidden"
          style={{
            background: 'var(--sidebar-bg)',
            borderColor: 'var(--sidebar-border)',
            color: 'var(--sidebar-text)',
          }}
        >
        <div className="flex flex-col h-full">
          
          <div className={`p-6 md:p-8 flex items-center gap-4 transition-all duration-300 border-b border-white/5 shrink-0 ${isCollapsed ? 'justify-center' : ''}`}>
            <div className="w-12 h-12 bg-white/70 rounded-2xl border border-white/10 flex items-center justify-center shadow-sm shrink-0 overflow-hidden">
              <img src="logo.png" className="w-full h-full object-contain p-2" alt="VisageTrack Logo" />
            </div>
            {!isCollapsed && (
              // <span className="text-lg font-black tracking-tighter bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent animate-in fade-in duration-500 whitespace-nowrap">
              <span
                className="text-lg font-black tracking-tighter whitespace-nowrap"
                style={{
                  color: 'var(--sidebar-text-active)',
                }}
              >
                VisageTrack
              </span>
            )}
          </div>

          <nav className="flex-1 overflow-y-auto p-4 md:p-6 space-y-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {menuItems.map((item) => (
              <button
                key={item.view}
                onClick={() => setView(item.view)}
                className={`w-full flex items-center gap-4 p-4 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all relative group ${
                  // currentView === item.view 
                  //   ? 'bg-emerald-600 text-white shadow-xl shadow-emerald-600/20' 
                  //   : 'text-slate-400 hover:text-white hover:bg-white/5'
                      currentView === item.view
                        ? 'shadow-xl'
                        : 'hover:opacity-100 opacity-80'
                } ${isCollapsed ? 'justify-center' : ''}`}
              >
                {/* <i className={`fas ${item.icon} text-base w-6 flex justify-center`}></i> */}
                <i
                  className={`fas ${item.icon} text-base w-6 flex justify-center`}
                  style={{
                    color:
                      currentView === item.view
                        ? 'var(--bg-main)'
                        : 'var(--sidebar-text)',
                  }}
                ></i>

                {!isCollapsed && (
                  <span className="animate-in slide-in-from-left-2 duration-300 truncate">
                    {item.label}
                  </span>
                )}
                {isCollapsed && (
                  <div className="absolute left-full ml-6 px-4 py-3 bg-white text-slate-950 text-[10px] font-black uppercase tracking-widest rounded-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-50 shadow-2xl">
                    {item.label}
                  </div>
                )}
              </button>
            ))}
          </nav>

          {/* <div className="p-6 md:p-8 border-t border-white/5 bg-slate-950 space-y-4 shrink-0"> */}
          <div
            className="p-6 md:p-8 space-y-4 shrink-0"
            style={{
              background: 'var(--sidebar-bg)',
              borderTop: '1px solid var(--sidebar-border)',
            }}
          >
            <div 
              onClick={() => setView(ViewState.PROFILE)}
              className={`flex items-center gap-4 cursor-pointer group ${isCollapsed ? 'justify-center' : ''}`}
            >
              <div className="relative shrink-0">
                <img src={user.avatar} className="w-12 h-12 rounded-2xl grayscale border border-white/10 object-cover group-hover:grayscale-0 transition-all shadow-md" alt="Avatar" />
                {/* <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-slate-950"></div> */}
                <div
                  className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2"
                  style={{
                    background: 'var(--chart-accent)',
                    borderColor: 'var(--sidebar-bg)',
                  }}
                ></div>
              </div>
              {!isCollapsed && (
                <div className="flex-1 min-w-0 animate-in fade-in duration-500">
                  {/* <p className="text-xs font-black text-white truncate uppercase tracking-tighter group-hover:text-emerald-500 transition-colors"> */}
                  <p
                    className="text-xs font-black truncate uppercase tracking-tighter"
                    style={{ color: 'var(--sidebar-text-active)' }}
                  >
                    {user.name}
                  </p>
                  {/* <p className="text-[10px] font-black text-slate-500 truncate uppercase tracking-widest"> */}
                  <p
                    className="text-[10px] font-black truncate uppercase tracking-widest"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {user.role} OPERATOR
                  </p>
                </div>
              )}
            </div>

            <button 
              onClick={onLogout}
            //   className={`w-full flex items-center justify-center gap-3 py-4 rounded-2xl bg-white/5 border border-white/5 text-slate-400 hover:text-red-500 hover:bg-red-500/10 hover:border-red-500/30 transition-all active:scale-95 ${isCollapsed ? 'px-0' : 'px-6'}`}
            // >
            className={`w-full flex items-center justify-center gap-3 py-4 rounded-2xl transition-all active:scale-95 ${isCollapsed ? 'px-0' : 'px-6'}`}
              style={{
                background: 'transparent',
                border: '1px solid var(--sidebar-border)',
                color: 'var(--sidebar-text)',
              }} 
            >
              <i className="fas fa-sign-out-alt text-base"></i>
              {!isCollapsed && (
                <span className="text-xs font-black uppercase tracking-widest animate-in fade-in duration-500">
                  Exit Session
                </span>
              )}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};

export default Sidebar;
