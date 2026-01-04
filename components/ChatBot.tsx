import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { FaceRecord, AttendanceEntry, CameraDevice } from '../types';
import { useMemo } from 'react';

interface ChatBotProps {
  records: FaceRecord[];
  devices: CameraDevice[];
}


interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const ChatBot: React.FC<ChatBotProps> = ({ records, devices }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [allAttendance, setAllAttendance] = useState<AttendanceEntry[]>([]);

  useEffect(() => {
    const userId = localStorage.getItem("userId");
    if (!userId) return;

    const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
    fetch(`${API_BASE}/attendance`, {
      headers: { "X-User-Id": userId }
    })
      .then(res => res.json())
      .then(data => setAllAttendance(Array.isArray(data) ? data : []))
      .catch(() => setAllAttendance([]));
  }, []);

  const yesterdayStats = useMemo(() => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const seen = new Map<string, AttendanceEntry>();

    for (const entry of allAttendance) {
      const d = new Date(entry.timestamp);

      if (
        d.getFullYear() === yesterday.getFullYear() &&
        d.getMonth() === yesterday.getMonth() &&
        d.getDate() === yesterday.getDate()
      ) {
        if (!seen.has(entry.studentId)) {
          seen.set(entry.studentId, entry);
        }
      }
    }

    return {
      count: seen.size,
      names: Array.from(seen.values()).map(e => e.personName)
    };
  }, [allAttendance]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  const systemInstruction = `You are VisageTrack Assistant, an internal system chatbot for an institutional face recognition and attendance platform.
Your role is to read, understand, and summarize data from the VisageTrack dashboard pages and respond to user questions in a clear, structured, and concise format.

You do not speculate, assume, or invent data.
You respond only using the data available from the dashboard context provided to you.

🔹 RESPONSE STYLE (VERY IMPORTANT)
1. Structured, Not Paragraphs: Use simple headings and bullet points.
2. Page-Aware Responses: If the user asks about a specific section, summarize only that data.
3. Be Honest About Limitations: If data is missing (e.g. 0 records), say so clearly.

🔹 TONE: Professional, Neutral, Institutional. No emojis. No marketing language.

🔹 CURRENT DASHBOARD CONTEXT:
${JSON.stringify({
  summary: {
    totalIdentities: records.length,
    totalLogs: allAttendance.length,

    attendance: {
      yesterday: {
        count: yesterdayStats.count,
        students: yesterdayStats.names
      }
    },

    devices: {
      active: devices.filter(d => d.status === 'ONLINE').length,
      offline: devices.filter(d => d.status === 'OFFLINE').length
    }
  },

  recentAttendance: allAttendance.slice(0, 5).map(a => ({
    name: a.personName,
    time: new Date(a.timestamp).toLocaleString(),
    device: a.deviceId
  }))
  })}`;

  const handleSend = async () => {
    if (!input.trim() || isTyping) return;

    const userMessage: Message = { role: 'user', content: input };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsTyping(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: input,
        config: {
          systemInstruction: systemInstruction,
          temperature: 0.1, // Keep it factual
        },
      });

      // Filter out markdown symbols requested by user (###, *, **)
      const rawText = response.text || "System communication error: No response text generated.";
      const cleanText = rawText.replace(/[#*]/g, '').trim();

      const assistantMessage: Message = { 
        role: 'assistant', 
        content: cleanText 
      };
      setMessages(prev => [...prev, assistantMessage]);
    } catch (error) {
      setMessages(prev => [...prev, { 
        role: 'assistant', 
        content: "CRITICAL ERROR: Neural Link Interrupted. Please check API provision." 
      }]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-[100] flex flex-col items-end">
      {/* Chat Window - Reduced dimensions (w-340px h-520px) */}
      {isOpen && (
        <div className="w-[340px] h-[520px] bg-white rounded-[2rem] border border-slate-100 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-6 duration-500 mb-4">
          {/* Header - Compact padding */}
          <div className="bg-slate-950 p-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-white/10 rounded-lg flex items-center justify-center border border-white/10">
                <i className="fas fa-robot text-white text-sm"></i>
              </div>
              <div>
                <h3 className="text-[10px] font-black text-white uppercase tracking-widest">Neural Assistant</h3>
                <div className="flex items-center gap-1.5">
                  <span className="w-1 h-1 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span className="text-[7px] font-black text-slate-400 uppercase tracking-widest">Protocol Active</span>
                </div>
              </div>
            </div>
            <button 
              onClick={() => setIsOpen(false)}
              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-slate-500 transition-colors"
            >
              <i className="fas fa-times text-xs"></i>
            </button>
          </div>

          {/* Messages Area - Compact padding */}
          <div 
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-6 space-y-4 scroll-smooth bg-slate-50/30"
          >
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center px-6">
                <i className="fas fa-terminal text-3xl mb-4 text-slate-300"></i>
                <p className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">Institutional Engine Standby</p>
                <p className="text-[8px] font-bold mt-3 leading-relaxed uppercase text-slate-400">Request intelligence summaries for nodes or identities.</p>
              </div>
            )}

            {messages.map((msg, i) => (
              <div 
                key={i} 
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-in fade-in duration-300`}
              >
                <div 
                  className={`max-w-[90%] px-4 py-3 rounded-xl text-[10px] font-bold leading-relaxed shadow-sm ${
                    msg.role === 'user' 
                      ? 'bg-slate-950 text-white rounded-tr-none' 
                      : 'bg-white border border-slate-100 text-slate-700 rounded-tl-none whitespace-pre-wrap'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}
            
            {isTyping && (
              <div className="flex justify-start animate-pulse">
                <div className="bg-white border border-slate-100 px-4 py-3 rounded-xl rounded-tl-none">
                  <div className="flex gap-1">
                    <div className="w-1 h-1 bg-slate-400 rounded-full"></div>
                    <div className="w-1 h-1 bg-slate-400 rounded-full"></div>
                    <div className="w-1 h-1 bg-slate-400 rounded-full"></div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Input Area - Compact padding */}
          <div className="p-6 border-t border-slate-50 bg-white">
            <div className="relative">
              <input 
                type="text" 
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder="Query system state..."
                className="w-full bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 text-[9px] font-black uppercase tracking-widest text-slate-950 focus:outline-none focus:border-slate-950 transition-all placeholder:text-slate-400"
                style={{ backgroundColor: '#f8fafc', color: '#0f172a' }}
              />
              <button 
                onClick={handleSend}
                disabled={!input.trim() || isTyping}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 bg-slate-950 text-white rounded-lg flex items-center justify-center hover:bg-slate-800 disabled:opacity-30 transition-all"
              >
                <i className="fas fa-arrow-up text-[10px]"></i>
              </button>
            </div>
            <p className="text-[6px] font-black text-slate-400 uppercase tracking-widest mt-3 text-center">Neural Assistant • Gemini Core</p>
          </div>
        </div>
      )}

      {/* Toggle Button - Slightly smaller */}
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className={`w-14 h-14 rounded-full shadow-2xl flex items-center justify-center transition-all duration-500 hover:scale-105 active:scale-95 border-4 border-white ${isOpen ? 'bg-slate-950 rotate-90' : 'bg-slate-950'}`}
      >
        <i className={`fas ${isOpen ? 'fa-times' : 'fa-robot'} text-white text-lg`}></i>
        {!isOpen && (
          <div className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-emerald-500 rounded-full border-4 border-white animate-bounce"></div>
        )}
      </button>
    </div>
  );
};

export default ChatBot;
