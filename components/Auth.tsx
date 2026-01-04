import React, { useState } from 'react';
import { User } from '../types';
import { useEffect } from 'react';


interface AuthProps {
  onAuthSuccess: (user: User) => void;
  onBack: () => void;
}

const Auth: React.FC<AuthProps> = ({ onAuthSuccess, onBack }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  const handleManualAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
    const endpoint =
    mode === 'login'
      ? `${API_BASE}/login`
      : `${API_BASE}/signup`;

    const form = new FormData();
    
    form.append('email', email);
    form.append('password', password);
    if (mode === 'signup') form.append('name', name);

    if (mode === 'signup' && !name.trim()) {
      alert("Name is required");
      return;
    }


    const res = await fetch(endpoint, {
      method: 'POST',
      body: form
    });

    if (!res.ok) {
      const err = await res.text();

      if (err.includes("Google")) {
        alert("This account was created using Google. Please use Google Sign-In.");
      } 
      else if (err.includes("Invalid credentials")) {
        alert("Incorrect email or password. If you signed up with Google, use Google Sign-In.");
      } 
      else if (err.includes("Email already registered")) {
        alert("This email is already registered. Please log in or use Google Sign-In.");
      } 
      else {
        alert(err);
      }

      return;
    }

  const user: User = await res.json();
  onAuthSuccess(user);
  localStorage.setItem("visagetrack_user", JSON.stringify(user));
  localStorage.setItem("userId", user.id);
};

  const handleGoogleAuth = async (token: string) => {
    const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
    const res = await fetch(`${API_BASE}/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token })
    });

    if (!res.ok) {
      const err = await res.text();
      alert("Google Sign-In failed: " + (err || "Unknown error. Try again or use email/password."));
      return;
    }

    const user: User = await res.json();
    onAuthSuccess(user);
    localStorage.setItem("visagetrack_user", JSON.stringify(user));
    localStorage.setItem("userId", user.id);
  };


  useEffect(() => {
    const waitForGoogle = setInterval(() => {
      if (window.google?.accounts?.id) {
        clearInterval(waitForGoogle);

        google.accounts.id.initialize({
          client_id: "42407498438-n1kevj9aap56957roc3p5qbr7r2bviqj.apps.googleusercontent.com",
          callback: (res: any) => handleGoogleAuth(res.credential),
        });

        google.accounts.id.renderButton(
          document.getElementById("google-btn"),
          {
            theme: "outline",
            size: "large",
            text: "continue_with",
            shape: "pill",
            width: 280,
          }
        );
      }
    }, 100);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-0 md:p-6 animate-in fade-in duration-700">
      <div className="w-full max-w-6xl bg-white md:rounded-[3rem] shadow-2xl shadow-slate-200/50 overflow-hidden flex flex-col md:flex-row min-h-[100vh] md:min-h-[800px]">
        
        {/* Left Side: Branding & Info - Intentionally Dark Surface */}
        <div className="hidden md:flex md:w-5/12 bg-slate-950 p-16 flex-col justify-between border-r border-white/5 relative overflow-hidden">
          <div className="relative z-10">
            <div className="w-16 h-16 bg-white/70 rounded-2xl flex items-center justify-center mb-12 shadow-xl cursor-pointer border border-white/10 backdrop-blur-md" onClick={onBack}>
              <img src="logo.png" className="w-full h-full object-contain p-3" alt="VisageTrack" />
            </div>
            <h2 className="text-5xl font-black tracking-tighter leading-none mb-6 uppercase !text-white">
              SECURE <br />
              NEURAL <br />
              ACCESS.
            </h2>
            <p className="text-slate-300 font-bold text-lg leading-relaxed max-w-xs">
              Initialize your institutional biometric protocol. Managed identity, privacy-first audit logs, and real-time edge processing.
            </p>
          </div>
          
          <div className="relative z-10">
            <div className="flex items-center gap-4 mb-8">
              <div className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center bg-white/5">
                <i className="fas fa-shield-halved text-sm text-white"></i>
              </div>
              <span className="text-xs font-black uppercase tracking-[0.3em] text-white">Encryption Active</span>
            </div>
          </div>

          <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/5 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2"></div>
          <div className="absolute bottom-0 left-0 w-64 h-64 bg-slate-800/20 rounded-full blur-[80px] translate-y-1/2 -translate-x-1/4"></div>
        </div>

        {/* Right Side: Auth Form */}
        <div className="flex-1 p-8 md:p-20 flex flex-col justify-center bg-white relative">
          
          <div className="md:hidden flex flex-col items-center mb-12">
            <div className="w-12 h-12 bg-slate-950 rounded-xl flex items-center justify-center mb-4 shadow-xl" onClick={onBack}>
              <img src="logo.png" className="w-full h-full object-contain p-2" alt="VisageTrack" />
            </div>
            <span className="text-lg font-black tracking-tighter bg-gradient-to-r from-slate-900 to-slate-600 bg-clip-text text-transparent uppercase">
              VisageTrack
            </span>
          </div>

          <div className="max-w-md mx-auto w-full">
            <header className="mb-10 text-center md:text-left">
              <h3 className="text-3xl font-black text-slate-950 uppercase tracking-tighter mb-2">
                {mode === 'login' ? 'Welcome Back' : 'Create Identity'}
              </h3>
              <p className="text-slate-600 font-bold text-sm">
                {mode === 'login' ? 'Access your institutional dashboard.' : 'Register for the biometric standard.'}
              </p>
            </header>

            <div className="flex bg-slate-50 p-1.5 rounded-2xl mb-8 border border-slate-200 shadow-inner">
              <button 
                onClick={() => setMode('login')}
                className={`flex-1 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${mode === 'login' ? 'bg-white text-slate-950 shadow-md' : 'text-slate-500'}`}
              >
                Login
              </button>
              <button 
                onClick={() => setMode('signup')}
                className={`flex-1 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${mode === 'signup' ? 'bg-white text-slate-950 shadow-md' : 'text-slate-500'}`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleManualAuth} className="space-y-5 mb-8">
              {mode === 'signup' && (
                <div className="animate-in slide-in-from-top-2">
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2 ml-1">Full Name</label>
                  <input 
                    type="text" 
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full bg-white border border-slate-300 rounded-2xl px-6 py-4 text-sm font-bold text-slate-950 focus:outline-none focus:border-slate-950 transition-all shadow-sm"
                    style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2 ml-1">Institutional Email</label>
                <input 
                  type="email" 
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@institution.com"
                  className="w-full bg-white border border-slate-300 rounded-2xl px-6 py-4 text-sm font-bold text-slate-950 focus:outline-none focus:border-slate-950 transition-all shadow-sm"
                  style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                />
              </div>
              <div>
                <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2 ml-1">Security Key</label>
                <input 
                  type="password" 
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-white border border-slate-300 rounded-2xl px-6 py-4 text-sm font-bold text-slate-950 focus:outline-none focus:border-slate-950 transition-all shadow-sm"
                  style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
                />
              </div>
              <button 
                type="submit"
                className="w-full bg-slate-950 text-white py-5 rounded-2xl font-black text-[13px] uppercase tracking-[0.2em] shadow-2xl hover:opacity-90 transition-all transform active:scale-[0.98] mt-4"
              >
                {mode === 'login' ? 'Authorize Access' : 'Register Protocol'}
              </button>
            </form>

            <div className="relative flex items-center mb-8">
              <div className="flex-grow border-t border-slate-100"></div>
              <span className="flex-shrink mx-4 text-xs font-black text-slate-400 uppercase tracking-widest">Provisioning</span>
              <div className="flex-grow border-t border-slate-100"></div>
            </div>

            <div className="gap-4 mb-12">
  
            {/* GOOGLE */}
            <div className="flex justify-center">
              <div id="google-btn" className="w-full max-w-[250px]"></div>
            </div>

          </div>



            <button 
              onClick={onBack}
              className="mt-12 w-full text-xs font-black text-slate-400 hover:text-slate-950 uppercase tracking-[0.5em] transition-colors flex items-center justify-center gap-3 group"
            >
              <i className="fas fa-arrow-left transition-transform group-hover:-translate-x-1"></i>
              Back to Landing
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Auth;
