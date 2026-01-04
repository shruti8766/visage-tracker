
import React, { useState } from 'react';
import { FaceRecord } from '../types';

interface StudentManagerProps {
  records: FaceRecord[];
  userId: string; 
  onDelete: (id: string) => void;
  onBulkAdd: (records: FaceRecord[]) => void;
}

const StudentManager: React.FC<StudentManagerProps> = ({ records, userId, onDelete, onBulkAdd }) => {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: '', email: '', institution: '' });

  const filtered = records.filter(r => 
    r.name.toLowerCase().includes(search.toLowerCase()) || 
    r.id.toLowerCase().includes(search.toLowerCase())
  );

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(
      `PERMANENT ACTION: Are you sure you want to purge the identity records for ${name}?`
    )) return;

    try {
      const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
      const res = await fetch(`${API_BASE}/students/${id}`, {
        method: 'DELETE',
        headers: {
          "X-User-Id": userId
        }
      });

      if (!res.ok) {
        throw new Error(await res.text());
      }

      onDelete(id);
    } catch (e) {
      alert("Delete failed: unauthorized or server error");
    }
  };


  const startEdit = (record: FaceRecord) => {
    const rec = record as any; // Safe cast since backend data has these fields
    setEditingId(record.id);
    setEditForm({ 
      name: record.name, 
      email: rec.email || '',
      institution: rec.institution || 'VisageTrack Campus'
    });
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;

    const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
    const res = await fetch(`${API_BASE}/students/${editingId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Id': userId
      },
      body: JSON.stringify(editForm)
    });

    if (!res.ok) {
      alert("Update failed");
      return;
    }

    alert("Metadata update transmitted successfully.");
    setEditingId(null);
    onBulkAdd([]); // refresh list
  };

  return (
    <div
        className="animate-in fade-in duration-500 relative min-h-screen"
        style={{ backgroundColor: "var(--bg-main)" }}
      >
      <header className="mb-14 flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div>
          <h1 className="flex items-center gap-3 text-4xl font-black text-slate-950 mb-3 uppercase tracking-tighter">
            <i className="fas fa-users-gear text-4xl opacity-80"></i>
            <span>Identity Management</span>
          </h1>

          <p className="text-slate-900 font-bold uppercase tracking-widest text-[10px]">
            Institutional Directory: Neural Profiles Managed.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 w-full lg:w-auto">
          <div className="relative flex-grow sm:w-80">
            <i className="fas fa-search absolute left-6 top-1/2 -translate-y-1/2 text-slate-400"
            style={{ color: "var(--text-secondary)" }} ></i>
            <input 
              type="text" 
              placeholder="Filter by name or ID..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-2xl pl-16 pr-8 py-4 text-sm font-black text-slate-950 focus:outline-none focus:border-slate-950 transition-all shadow-sm"
              style={{
                backgroundColor: "var(--input-bg)",
                border: "1px solid var(--input-border)",
                color: "var(--text-primary)"
              }}
            />
          </div>
        </div>
      </header>

      {/* EDIT MODAL */}
      {editingId && (
        <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-[200] flex items-center justify-center p-6 animate-in fade-in duration-300">
           <div
              className="w-full max-w-xl rounded-[3rem] p-12 shadow-2xl scale-in-95 animate-in"
              style={{
                backgroundColor: "var(--card-bg)",
                border: "1px solid var(--card-border)",
                color: "var(--text-body)"
              }}
            >
              <h3 className="text-2xl font-black text-slate-950 uppercase tracking-tighter mb-10">Edit Identity Meta</h3>
              <form onSubmit={handleUpdate} className="space-y-6">
                 <div>
                   <label className="text-[10px] font-black text-slate-950 uppercase tracking-widest mb-3 block">Full Name</label>
                   <input type="text" value={editForm.name} onChange={e => setEditForm({...editForm, name: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 font-bold text-slate-950" />
                 </div>
                 <div>
                   <label className="text-[10px] font-black text-slate-950 uppercase tracking-widest mb-3 block">Email</label>
                   <input type="text" value={editForm.email} onChange={e => setEditForm({...editForm, email: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 font-bold text-slate-950" />
                 </div>
                 <div className="flex gap-4 pt-6">
                    <button type="button" onClick={() => setEditingId(null)} className="flex-1 py-4 rounded-xl border border-slate-300 font-black uppercase text-[10px] tracking-widest">Abort</button>
                    <button type="submit" className="flex-1 py-4 rounded-xl bg-slate-950 text-white font-black uppercase text-[10px] tracking-widest shadow-lg">Save Changes</button>
                 </div>
              </form>
           </div>
        </div>
      )}

      <div className="bg-white rounded-[3.5rem] border border-slate-200 shadow-sm overflow-hidden"
      style={{
        backgroundColor: "var(--card-bg)",
        border: "1px solid var(--card-border)"
      }}>
        <table className="w-full text-left">
          <thead>
            <tr className="bg-slate-50"
            style={{ backgroundColor: "var(--bg-main)" }}
            >
              <th className="px-10 py-8 text-[9px] font-black uppercase tracking-[0.3em] text-slate-950"style={{ color: "var(--text-heading)" }}>Biometric Profile</th>
              <th className="px-10 py-8 text-[9px] font-black uppercase tracking-[0.3em] text-slate-950"style={{ color: "var(--text-heading)" }}>ID Serial</th>
              <th className="px-10 py-8 text-[9px] font-black uppercase tracking-[0.3em] text-slate-950"style={{ color: "var(--text-heading)" }}>Status</th>
              <th className="px-10 py-8 text-[9px] font-black uppercase tracking-[0.3em] text-slate-950">Action Cluster</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-10 py-32 text-center text-[10px] font-black uppercase tracking-widest text-slate-400">
                  <i className="fas fa-folder-open block text-4xl mb-6 opacity-20"></i>
                  Institutional directory is empty.
                </td>
              </tr>
            ) : (
              filtered.map((r) => (
                <tr
                    key={r.id}
                    className="transition-colors"
                    style={{
                      backgroundColor: "var(--table-row-bg)"
                    }}
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.backgroundColor = "var(--table-row-hover)")
                    }
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.backgroundColor = "var(--table-row-bg)")
                    }
                  >
                  <td className="px-10 py-8">
                    <div className="flex items-center gap-5">
                      <div className="w-12 h-12 rounded-2xl bg-white overflow-hidden grayscale border border-slate-300 flex items-center justify-center text-slate-300">
                         <i className="fas fa-user-circle text-2xl"></i>
                      </div>
                      <div>
                        <p className="font-black text-slate-950 text-sm uppercase tracking-tight">{r.name}</p>
                        <p className="text-[8px] font-black text-slate-500 uppercase tracking-widest">Enrolled Identity</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-10 py-8 text-slate-950 font-bold text-xs uppercase tracking-widest">{r.id}</td>
                  <td className="px-10 py-8">
                    <div className="flex items-center gap-2">
                       <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
                       <span className="text-[9px] font-black uppercase tracking-widest text-slate-950">Active Vector</span>
                    </div>
                  </td>
                  <td className="px-10 py-8">
                    <div className="flex gap-6 items-center">
                       <button 
                        onClick={() => startEdit(r)}
                        className="text-slate-400 hover:text-slate-950 transition-colors flex items-center gap-2 text-[9px] font-black uppercase tracking-widest"
                       >
                         <i className="fas fa-pen-to-square"></i>
                         Edit
                       </button>
                       <button 
                        onClick={() => handleDelete(r.id, r.name)}
                        className="text-slate-400 hover:text-red-600 transition-colors flex items-center gap-2 text-[9px] font-black uppercase tracking-widest"
                      >
                        <i className="fas fa-trash-can"></i>
                        Purge
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default StudentManager;
