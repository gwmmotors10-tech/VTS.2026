import React, { useState, useEffect } from 'react';
import { User, ReworkSession, SHOPS, ReworkMaterial } from '../types';
import { db } from '../services/mockSupabase';
import { ArrowLeft, Play, Pause, CheckSquare, Clock, Download, Circle, X, Plus, Trash } from 'lucide-react';

interface Props {
  user: User;
  onBack: () => void;
}

export default function Reworkers({ user, onBack }: Props) {
  const [session, setSession] = useState<Partial<ReworkSession>>({
    vin: '',
    shop: SHOPS[0],
    defectsCount: 0,
    observations: ''
  });
  const [materials, setMaterials] = useState<ReworkMaterial[]>([]);
  const [newMaterial, setNewMaterial] = useState({ name: '', qty: 1 });

  const [activeTimer, setActiveTimer] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  // Real-time list
  const [allReworkers, setAllReworkers] = useState<User[]>([]);
  const canViewRealTime = user.role === 'Admin' || user.permissions.includes('VIEW_REALTIME_STATUS');

  // Detailed History Modal
  const [selectedReworker, setSelectedReworker] = useState<User | null>(null);
  const [reworkerHistory, setReworkerHistory] = useState<ReworkSession[]>([]);

  useEffect(() => {
    const fetchReworkers = async () => {
        const users = await db.getUsers();
        setAllReworkers(users.filter(u => u.role === 'Reworker'));
    };

    if(canViewRealTime) {
        fetchReworkers();
        const interval = setInterval(fetchReworkers, 2000);
        return () => clearInterval(interval);
    }
  }, [canViewRealTime]);

  useEffect(() => {
    let interval: any;
    if (isRunning) {
      interval = setInterval(() => setActiveTimer(t => t + 1), 1000);
    }
    return () => clearInterval(interval);
  }, [isRunning]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const addMaterial = () => {
      if(!newMaterial.name) return;
      setMaterials([...materials, { ...newMaterial }]);
      setNewMaterial({ name: '', qty: 1 });
  };

  const removeMaterial = (index: number) => {
      setMaterials(materials.filter((_, i) => i !== index));
  };

  const startRepair = () => {
    if (!session.vin || session.vin.length !== 17) return alert('Enter valid VIN (17 alphanumeric characters)');
    // simple alphanumeric check
    if (!/^[a-zA-Z0-9]{17}$/.test(session.vin)) return alert('VIN must be 17 alphanumeric characters.');

    setIsRunning(true);
    db.updateUserStatus(user.username, 'ONLINE');
  };

  const pauseRepair = () => {
    setIsRunning(false);
    db.updateUserStatus(user.username, 'PAUSED');
  };

  const finishRepair = () => {
    setIsRunning(false);
    const completed = window.confirm('Was the repair finished? (维修完成了吗?)');
    let reason = '';
    if (!completed) {
      reason = prompt('Reason for not finishing? (未完成原因?)') || 'Unknown';
    }

    db.addRework({
      id: Math.random().toString(),
      vin: session.vin!,
      user: user.fullName,
      startTime: new Date().toISOString(), 
      endTime: new Date().toISOString(),
      status: 'COMPLETED',
      defectsCount: session.defectsCount || 0,
      shop: session.shop || '',
      observations: session.observations || '',
      materials: materials,
      notFinishedReason: reason
    });
    
    db.updateUserStatus(user.username, 'OFFLINE');

    alert('Session Saved');
    setSession({ vin: '', defectsCount: 0, observations: '' });
    setMaterials([]);
    setActiveTimer(0);
  };

  const handleExport = async () => {
      const allReworks = await db.getReworks();
      let data = allReworks.map(r => ({
          ...r,
          materials: r.materials.map(m => `${m.name}(${m.qty})`).join(', ')
      }));
      if (startDate) data = data.filter(r => r.startTime.split('T')[0] >= startDate);
      if (endDate) data = data.filter(r => r.startTime.split('T')[0] <= endDate);
      db.exportData(data, 'Reworker_Sessions');
  };

  const handleReworkerClick = async (rw: User) => {
     const allReworks = await db.getReworks();
     const history = allReworks.filter(r => r.user === rw.fullName);
     setReworkerHistory(history);
     setSelectedReworker(rw);
  };

  const getStatusColor = (status?: string) => {
    if (status === 'ONLINE') return 'text-green-500';
    if (status === 'PAUSED') return 'text-yellow-500';
    return 'text-slate-500';
  };

  return (
    <div className="flex flex-col min-h-screen pb-10">
       <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
             <button onClick={onBack} className="p-2 bg-slate-800 rounded-full hover:bg-slate-700">
               <ArrowLeft />
             </button>
             <h2 className="text-2xl font-bold">Reworkers (返工人员)</h2>
          </div>
          <div className="flex items-center gap-2 bg-slate-800 p-1 rounded-lg border border-slate-700">
             <span className="text-xs text-slate-400 pl-2">From:</span>
             <input 
                type="date" 
                className="bg-transparent text-sm text-slate-300 outline-none px-2"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
             />
             <span className="text-xs text-slate-400">To:</span>
             <input 
                type="date" 
                className="bg-transparent text-sm text-slate-300 outline-none px-2"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
             />
             <button onClick={handleExport} className="bg-green-600 px-3 py-1.5 rounded hover:bg-green-700 text-sm font-bold flex gap-1">
               <Download size={16} /> XLSX
             </button>
           </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Input Area */}
        <div className="bg-slate-800 p-8 rounded-xl border border-slate-700 shadow-2xl">
          <div className="text-center mb-8">
             <div className="text-6xl font-mono font-bold text-blue-400 mb-2">{formatTime(activeTimer)}</div>
             <div className="text-slate-400 uppercase tracking-widest text-sm">Session Duration</div>
          </div>

          <div className="space-y-4">
             <input 
                className="w-full bg-slate-900 p-3 rounded border border-slate-600 text-lg" 
                placeholder="VIN Number (17 Chars)" 
                value={session.vin} 
                onChange={e => setSession({...session, vin: e.target.value.toUpperCase()})}
                maxLength={17}
             />
             <select className="w-full bg-slate-900 p-3 rounded border border-slate-600" value={session.shop} onChange={e => setSession({...session, shop: e.target.value})}>
               {SHOPS.map(s => <option key={s}>{s}</option>)}
             </select>
             <input className="w-full bg-slate-900 p-3 rounded border border-slate-600" type="number" placeholder="Defects Count" value={session.defectsCount} onChange={e => setSession({...session, defectsCount: parseInt(e.target.value)})} />
             <textarea className="w-full bg-slate-900 p-3 rounded border border-slate-600 h-24" placeholder="Observations" value={session.observations} onChange={e => setSession({...session, observations: e.target.value})} />
             
             {/* Materials Section */}
             <div className="bg-slate-900/50 p-4 rounded border border-slate-700">
                <h4 className="font-bold text-sm mb-2 text-slate-300">Materials Used</h4>
                {materials.map((m, i) => (
                    <div key={i} className="flex justify-between items-center text-sm bg-slate-800 p-2 rounded mb-2">
                        <span>{m.name} (x{m.qty})</span>
                        <button onClick={() => removeMaterial(i)} className="text-red-400 hover:text-red-300"><Trash size={14}/></button>
                    </div>
                ))}
                <div className="flex gap-2">
                    <input 
                        className="flex-1 bg-slate-800 p-2 rounded border border-slate-600 text-sm" 
                        placeholder="Material Name" 
                        value={newMaterial.name}
                        onChange={e => setNewMaterial({...newMaterial, name: e.target.value})}
                    />
                    <input 
                        type="number"
                        className="w-20 bg-slate-800 p-2 rounded border border-slate-600 text-sm" 
                        placeholder="Qty" 
                        value={newMaterial.qty}
                        onChange={e => setNewMaterial({...newMaterial, qty: parseInt(e.target.value)})}
                        min={1}
                    />
                    <button onClick={addMaterial} className="bg-blue-600 p-2 rounded text-white hover:bg-blue-700 flex items-center gap-1 text-sm font-bold">
                        <Plus size={16} /> Add
                    </button>
                </div>
             </div>
          </div>

          <div className="flex gap-4 mt-6">
            {!isRunning ? (
              <button onClick={startRepair} className="flex-1 bg-green-600 hover:bg-green-700 py-3 rounded-lg font-bold flex items-center justify-center gap-2">
                 <Play /> Start Repair
              </button>
            ) : (
              <button onClick={pauseRepair} className="flex-1 bg-yellow-600 hover:bg-yellow-700 py-3 rounded-lg font-bold flex items-center justify-center gap-2">
                 <Pause /> Pause
              </button>
            )}
            <button onClick={finishRepair} className="flex-1 bg-blue-600 hover:bg-blue-700 py-3 rounded-lg font-bold flex items-center justify-center gap-2">
               <CheckSquare /> Finish
            </button>
          </div>
        </div>

        {/* Realtime Status List (Restricted) */}
        {canViewRealTime ? (
            <div className="bg-slate-900 rounded-xl border border-slate-800 p-6 flex flex-col h-full min-h-[400px]">
            <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                <Clock size={18} /> Real-Time Reworkers Status
            </h3>
            <div className="space-y-4 flex-1">
                {allReworkers.length === 0 && <p className="text-slate-500 text-center">No reworkers found.</p>}
                {allReworkers.map(rw => (
                <div 
                    key={rw.id} 
                    onClick={() => handleReworkerClick(rw)}
                    className="bg-slate-800 p-4 rounded border border-slate-700 flex items-center gap-4 cursor-pointer hover:bg-slate-700 transition"
                >
                    <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center font-bold text-sm">
                        {rw.fullName.substring(0,2).toUpperCase()}
                    </div>
                    <div className="flex-1">
                    <div className="font-bold">{rw.fullName}</div>
                    <div className="text-xs text-slate-400">User ID: {rw.username}</div>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className={`text-xs font-bold ${getStatusColor(rw.reworkerStatus)}`}>
                            {rw.reworkerStatus || 'OFFLINE'}
                        </span>
                        <Circle size={12} fill="currentColor" className={getStatusColor(rw.reworkerStatus)} />
                    </div>
                </div>
                ))}
            </div>
            </div>
        ) : (
            <div className="bg-slate-900 rounded-xl border border-slate-800 p-6 flex flex-col items-center justify-center text-slate-500">
                <p>You do not have permission to view real-time status.</p>
            </div>
        )}
      </div>

      {/* User History Modal */}
      {selectedReworker && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
           <div className="bg-slate-800 p-6 rounded-xl w-3/4 max-w-4xl h-3/4 flex flex-col border border-slate-700">
               <div className="flex justify-between items-center mb-4 border-b border-slate-700 pb-2">
                  <h3 className="text-xl font-bold">History for {selectedReworker.fullName}</h3>
                  <button onClick={() => setSelectedReworker(null)}><X /></button>
               </div>
               <div className="flex-1 overflow-auto">
                   <table className="w-full text-left">
                       <thead className="bg-slate-900">
                           <tr>
                               <th className="p-2">Start Time</th>
                               <th className="p-2">VIN</th>
                               <th className="p-2">Shop</th>
                               <th className="p-2">Defects</th>
                               <th className="p-2">Status</th>
                           </tr>
                       </thead>
                       <tbody>
                           {reworkerHistory.map((h, i) => (
                               <tr key={i} className="border-b border-slate-700">
                                   <td className="p-2 text-sm">{new Date(h.startTime).toLocaleString()}</td>
                                   <td className="p-2 font-mono text-blue-400">{h.vin}</td>
                                   <td className="p-2 text-sm">{h.shop}</td>
                                   <td className="p-2 text-sm">{h.defectsCount}</td>
                                   <td className="p-2 text-sm">{h.status}</td>
                               </tr>
                           ))}
                           {reworkerHistory.length === 0 && <tr><td colSpan={5} className="p-4 text-center">No history found.</td></tr>}
                       </tbody>
                   </table>
               </div>
           </div>
        </div>
      )}
    </div>
  );
}