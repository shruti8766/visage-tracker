
import React, { useState, useMemo } from 'react';
import { AttendanceEntry, FaceRecord } from '../types';
import { useEffect } from 'react';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
interface HistoryProps {
  attendance: AttendanceEntry[];
  records: FaceRecord[];
}

type FilterMode = 'TODAY' | 'MONTH' | 'ALL' | 'DATE';

const History: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('TODAY');
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [attendance, setAttendance] = useState<AttendanceEntry[]>([]);
  const [userId, setUserId] = useState<string | null>(null);

  // Helper to parse timestamp into local Date object
  const parseTimestamp = (timestamp: any): Date => {
    if (typeof timestamp === 'number') {
      // Millisecond timestamp from Date.now() - already in correct format
      return new Date(timestamp);
    }
    
    // Handle ISO string format
    if (typeof timestamp === 'string') {
      // Parse the ISO string - JavaScript automatically converts UTC to local time
      const date = new Date(timestamp);
      
      // Verify it's a valid date
      if (isNaN(date.getTime())) {
        console.error('Invalid timestamp:', timestamp);
        return new Date();
      }
      
      return date;
    }
    
    // Fallback
    return new Date(timestamp);
  };

  useEffect(() => {
    const uid = localStorage.getItem("userId");
    setUserId(uid);
  }, []);

  useEffect(() => {
    if (!userId) return; // do nothing if not logged in

    const fetchAttendance = () => {
      const API_BASE = 'https://visage-api-aso3bjldka-uc.a.run.app';
      fetch(`${API_BASE}/attendance`, {
        headers: { "X-User-Id": userId }
      })
        .then(async res => {
          if (res.status === 401) {
            alert("Unauthorized. Please login again.");
            return [];
          }
          return res.json();
        })
        .then(data => {
          // Sort by timestamp descending (latest first)
          const sortedData = Array.isArray(data) 
            ? data.sort((a, b) => {
                const timeA = typeof a.timestamp === 'number' ? a.timestamp : new Date(a.timestamp).getTime();
                const timeB = typeof b.timestamp === 'number' ? b.timestamp : new Date(b.timestamp).getTime();
                return timeB - timeA;
              })
            : [];
          setAttendance(sortedData);
        })
        .catch(() => setAttendance([]));
    };

    // Initial fetch
    fetchAttendance();

    // Auto-refresh every 5 seconds to get latest data
    const refreshInterval = setInterval(fetchAttendance, 5000);

    return () => clearInterval(refreshInterval);
  }, [userId]);

  const latestAttendancePerStudent = useMemo(() => {
    const seen = new Map<string, AttendanceEntry>();

    for (const entry of attendance) {
      // because backend is DESC by timestamp,
      // first occurrence is the latest
      if (!seen.has(entry.studentId)) {
        seen.set(entry.studentId, entry);
      }
    }

    return Array.from(seen.values());
  }, [attendance]);


  // 1️⃣ Filtering Logic
  const filteredAttendance = useMemo(() => {
  const now = new Date();
  // Reset to start of day for accurate comparison
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  // 1️⃣ First filter by time & search
  const timeFiltered = attendance.filter(entry => {
    const entryDate = parseTimestamp(entry.timestamp);
    let matchesTime = true;

    if (filterMode === 'TODAY') {
      // Use timestamp range for accurate day matching
      matchesTime = entryDate >= todayStart && entryDate <= todayEnd;
    } 
    else if (filterMode === 'MONTH') {
      matchesTime =
        entryDate.getFullYear() === now.getFullYear() &&
        entryDate.getMonth() === now.getMonth();
    } 
    else if (filterMode === 'DATE') {
      const target = new Date(selectedDate);
      const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate(), 0, 0, 0, 0);
      const targetEnd = new Date(target.getFullYear(), target.getMonth(), target.getDate(), 23, 59, 59, 999);
      matchesTime = entryDate >= targetStart && entryDate <= targetEnd;
    }

    const matchesSearch =
      (entry.personName ?? "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (entry.studentId ?? "").toLowerCase().includes(searchTerm.toLowerCase());

    return matchesTime && matchesSearch;
  });

  // 2️⃣ Deduplicate per student *within that date* (keep latest entry per student)
  const seen = new Map<string, AttendanceEntry>();

  for (const entry of timeFiltered) {
    const existing = seen.get(entry.studentId);
    // Keep the entry with the latest timestamp
    if (!existing || parseTimestamp(entry.timestamp) > parseTimestamp(existing.timestamp)) {
      seen.set(entry.studentId, entry);
    }
  }

  // Sort by timestamp descending (latest first)
  return Array.from(seen.values()).sort((a, b) => 
    parseTimestamp(b.timestamp).getTime() - parseTimestamp(a.timestamp).getTime()
  );
}, [attendance, searchTerm, filterMode, selectedDate]);

  // const filteredAttendance = useMemo(() => {
  //   const now = new Date();
  //   return latestAttendancePerStudent.filter(entry => {
  //     const entryDate = new Date(entry.timestamp);
  //     let matchesTime = true;

  //     if (filterMode === 'TODAY') {
  //       matchesTime =
  //         entryDate.getFullYear() === now.getFullYear() &&
  //         entryDate.getMonth() === now.getMonth() &&
  //         entryDate.getDate() === now.getDate();
  //     } else if (filterMode === 'MONTH') {
  //       matchesTime =
  //         entryDate.getFullYear() === now.getFullYear() &&
  //         entryDate.getMonth() === now.getMonth();
  //     } else if (filterMode === 'DATE') {
  //       const target = new Date(selectedDate);
  //       matchesTime =
  //         entryDate.getFullYear() === target.getFullYear() &&
  //         entryDate.getMonth() === target.getMonth() &&
  //         entryDate.getDate() === target.getDate();
  //     }

  //     const matchesSearch =
  //       (entry.personName ?? "").toLowerCase().includes(searchTerm.toLowerCase()) ||
  //       (entry.studentId ?? "").toLowerCase().includes(searchTerm.toLowerCase());

  //     return matchesTime && matchesSearch;
  //   });
  // }, [latestAttendancePerStudent, searchTerm, filterMode, selectedDate]);

  // Export to Excel
  const exportToExcel = () => {
    if (filteredAttendance.length === 0) return;

    const wsData = [
      ["Identity", "ID", "Verification Date", "Time", "Confidence", "Device"]
    ];

    filteredAttendance.forEach(entry => {
      const dt = new Date(entry.timestamp);
      wsData.push([
        entry.personName,
        entry.studentId,
        dt.toLocaleDateString(),
        dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        entry.confidence,
        entry.deviceId
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // Format confidence as percentage
    const range = XLSX.utils.decode_range(ws['!ref']!);
    for (let R = 1; R <= range.e.r; ++R) {
      const cell = ws[XLSX.utils.encode_cell({ r: R, c: 4 })];
      if (cell) cell.z = '0%';
    }

    // Auto column widths
    const colWidths = wsData[0].map((_, colIdx) => ({
      wch: Math.max(...wsData.map(row => (row[colIdx] ? String(row[colIdx]).length : 0)) + 2)
    }));
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "AuditLogs");

    const filterLabel = filterMode === 'DATE' ? selectedDate : filterMode;
    XLSX.writeFile(wb, `VisageTrack_${filterLabel}.xlsx`);
  };

  // Export to CSV
  const exportToCSV = () => {
    if (filteredAttendance.length === 0) return;

    const headers = "Identity,ID,Date,Time,Confidence,Device\n";
    const rows = filteredAttendance.map(entry => {
      const dt = new Date(entry.timestamp);
      return [
        entry.personName,
        entry.studentId,
        dt.toLocaleDateString(),
        dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        entry.confidence,
        entry.deviceId
      ].join(',');
    }).join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    const filterLabel = filterMode === 'DATE' ? selectedDate : filterMode;
    a.download = `VisageTrack_${filterLabel}.csv`;
    a.click();
  };


  return (
    <div className="animate-in fade-in duration-600min-h-screen"
      style={{ backgroundColor: 'var(--bg-main)' }}>
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-12">
        <div>
          <h1 className="flex items-center gap-3 text-4xl font-black text-slate-950 mb-2 uppercase tracking-tighter">
            <i className="fas fa-calendar-days text-4xl opacity-80"></i>
            <span>Audit Logs</span>
          </h1>

          <p className="text-slate-900 font-bold uppercase tracking-widest text-[10px]">
            Immutable verification records for your workspace.
          </p>
        </div>

        <div className="flex items-center gap-4 w-full md:w-auto">
          <button 
            onClick={exportToCSV}
            disabled={filteredAttendance.length === 0}
            className="flex-1 md:flex-none bg-slate-950 hover:scale-105 disabled:opacity-30 disabled:hover:scale-100 text-white px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-3 shadow-xl shadow-slate-200"
          >
            <i className="fas fa-file-csv"></i>
            Export Current View
          </button>
        </div>
      </header>

      <div
        className="rounded-[3rem] shadow-sm overflow-hidden"
        style={{
          backgroundColor: 'var(--card-bg)',
          border: '1px solid var(--card-border)'
        }}
      >
        {/* Advanced Filter Bar */}
        <div className="p-8 border-b border-slate-100 flex flex-col xl:flex-row gap-8 items-center justify-between bg-slate-50"style={{
          backgroundColor: 'var(--card-bg)',
          borderColor: 'var(--card-border)'
        }}>
          
          {/* Identity Search */}
          <div className="relative w-full xl:w-[350px]">
            <i className="fas fa-search absolute left-6 top-1/2 -translate-y-1/2 text-slate-400"></i>
            <input 
              type="text" 
              placeholder="Search identity or ID..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-2xl pl-16 pr-8 py-4 text-xs font-black text-slate-950 focus:outline-none focus:border-slate-950 transition-all shadow-sm"
              style={{
                backgroundColor: 'var(--input-bg)',
                border: '1px solid var(--input-border)',
                color: 'var(--text-primary)'
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6">
            {/* Period Toggles */}
            <div className="flex bg-white p-1 rounded-2xl border border-slate-200 shadow-sm">
                <button 
                  onClick={() => setFilterMode('TODAY')}
                  className={`px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${filterMode === 'TODAY' ? 'bg-slate-950 text-white shadow-lg' : 'text-slate-500 hover:text-slate-950'}`}
                >
                  Today
                </button>
                <button 
                  onClick={() => setFilterMode('MONTH')}
                  className={`px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${filterMode === 'MONTH' ? 'bg-slate-950 text-white shadow-lg' : 'text-slate-500 hover:text-slate-950'}`}
                >
                  Month
                </button>
                <button 
                  onClick={() => setFilterMode('ALL')}
                  className={`px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${filterMode === 'ALL' ? 'bg-slate-950 text-white shadow-lg' : 'text-slate-500 hover:text-slate-950'}`}
                >
                  All
                </button>
            </div>

            {/* Date Specific Selector */}
            <div className="flex items-center gap-4 bg-white px-5 py-2 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Select Date</span>
                <input 
                  type="date" 
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setFilterMode('DATE');
                  }}
                  className="bg-transparent border-none text-[11px] font-black uppercase text-slate-950 outline-none cursor-pointer"
                />
            </div>
          </div>
        </div>

        {/* Audit Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr style={{ backgroundColor: 'var(--card-bg)' }}>
                <th className="px-10 py-8 text-[9px] font-black uppercase tracking-[0.3em] text-slate-950">Biometric Profile</th>
                <th className="px-10 py-8 text-[9px] font-black uppercase tracking-[0.3em] text-slate-950">ID Serial</th>
                <th className="px-10 py-8 text-[9px] font-black uppercase tracking-[0.3em] text-slate-950">Timestamp</th>
                <th className="px-10 py-8 text-[9px] font-black uppercase tracking-[0.3em] text-slate-950">Certainty Index</th>
                <th className="px-10 py-8 text-[9px] font-black uppercase tracking-[0.3em] text-slate-950">Audit State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAttendance.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-10 py-32 text-center">
                    <div className="flex flex-col items-center">
                        <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-6 border border-slate-100">
                           <i className="fas fa-calendar-xmark text-3xl text-slate-200"></i>
                        </div>
                        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400">No records for {filterMode === 'DATE' ? selectedDate : filterMode.toLowerCase()}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredAttendance.map((entry) => (
                  <tr
                      key={`${entry.id || entry.studentId}-${entry.timestamp}`}
                      className="transition-colors group"
                      style={{ backgroundColor: 'transparent' }}
                      onMouseEnter={e =>
                        (e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.03)')
                      }
                      onMouseLeave={e =>
                        (e.currentTarget.style.backgroundColor = 'transparent')
                      }
                    >
                    <td className="px-10 py-8">
                      <div className="flex items-center gap-5">
                        <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-950 group-hover:bg-slate-950 group-hover:text-white transition-all shadow-sm"style={{
                            backgroundColor: 'var(--card-bg)',
                            border: '1px solid var(--card-border)',
                            color: 'var(--text-primary)'
                          }}>
                          <i className="fas fa-user-check text-base"></i>
                        </div>
                        <span className="font-black text-slate-950 text-base uppercase tracking-tight">{entry.personName}</span>
                      </div>
                    </td>
                    <td className="px-10 py-8">
                       <span className="text-xs font-black text-slate-400 uppercase tracking-widest">{entry.studentId}</span>
                    </td>
                    <td className="px-10 py-8">
                       <div className="flex flex-col">
                          <span className="text-xs font-black text-slate-950 uppercase tracking-tighter">
                            {(() => {
                              const date = parseTimestamp(entry.timestamp);
                              return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                            })()}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                            {(() => {
                              const date = parseTimestamp(entry.timestamp);
                              // Force local timezone display with explicit locale
                              return date.toLocaleTimeString('en-US', { 
                                hour: '2-digit', 
                                minute: '2-digit', 
                                second: '2-digit', 
                                hour12: true,
                                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
                              });
                            })()}
                          </span>
                       </div>
                    </td>
                    <td className="px-10 py-8">
                      <div className="flex items-center gap-4">
                        <div className="w-32 h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                          <div 
                            className="h-full bg-slate-950 rounded-full transition-all duration-1000" 
                            style={{ width: `${entry.confidence * 100}%` }}
                          ></div>
                        </div>
                        <span className="text-xs font-black text-slate-950">{Math.round(entry.confidence * 100)}%</span>
                      </div>
                    </td>
                    <td className="px-10 py-8">
                      <span className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-emerald-50 text-emerald-700 text-[9px] font-black uppercase tracking-widest border border-emerald-200 shadow-sm">
                        <i className="fas fa-circle-check"></i>
                        Authorized
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Summary */}
        <div className="p-8 bg-slate-50 border-t border-slate-100 flex justify-between items-center"style={{
              backgroundColor: 'var(--card-bg)',
              borderColor: 'var(--card-border)'
            }}>
           <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
             Showing {filteredAttendance.length} of {attendance.length} Total Logs
           </p>
           <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
              <span className="text-[9px] font-black text-slate-950 uppercase tracking-widest">Live Audit Active</span>
           </div>
        </div>
      </div>
    </div>
  );
};

export default History;
