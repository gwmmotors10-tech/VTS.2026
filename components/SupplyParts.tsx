import React, { useState, useEffect } from 'react';
import { User, RequestPart } from '../types';
import { db } from '../services/mockSupabase';
import { ArrowLeft, Plus, Download, Trash, CheckCircle, AlertTriangle, XCircle } from 'lucide-react';

interface Props {
  user: User;
  onBack: () => void;
}

export default function SupplyParts({ user, onBack }: Props) {
  const [requests, setRequests] = useState<RequestPart[]>([]);
  const [activeTab, setActiveTab] = useState<'LINE' | 'REPAIR'>('LINE');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  const [lines, setLines] = useState<string[]>([]);
  const canManageLines = user.role === 'Admin' || user.permissions.includes('MANAGE_LINES');

  const [partsList, setPartsList] = useState<Array<{partNumber: string, partName: string, quantity: number}>>([]);
  const [currentPart, setCurrentPart] = useState({ partNumber: '', partName: '', quantity: 1 });

  const [formContext, setFormContext] = useState({
    vin: '',
    reason: '',
    line: ''
  });

  useEffect(() => {
    refresh();
    setLines(db.getLines());
  }, []);

  const refresh = async () => {
    const data = await db.getRequests();
    setRequests(data);
  };

  const getPartColor = (pn: string) => {
    if (pn.endsWith('8T')) return 'SUN GOLD BLACK';
    if (pn.endsWith('9C')) return 'HAMILTON WHITE';
    if (pn.endsWith('DX')) return 'NEBULA GREY';
    if (pn.endsWith('F3')) return 'AYERS GREY';
    if (pn.endsWith('H4')) return 'ATLANTIS BLUE';
    if (pn.endsWith('KU')) return 'KU GREY';
    return 'INCOLOR';
  };

  const addPartToList = () => {
      if(!currentPart.partNumber || !currentPart.partName) return;
      setPartsList([...partsList, currentPart]);
      setCurrentPart({ partNumber: '', partName: '', quantity: 1 });
  };

  const removePartFromList = (idx: number) => {
      setPartsList(partsList.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(partsList.length === 0) return alert("Please add at least one part.");

    for(const p of partsList) {
        const newReq: RequestPart = {
            id: Math.random().toString(36).substr(2, 9),
            vin: activeTab === 'REPAIR' ? formContext.vin : null,
            line: activeTab === 'LINE' ? formContext.line : undefined,
            partNumber: p.partNumber,
            partName: p.partName,
            quantity: p.quantity,
            reason: formContext.reason,
            requester: user.fullName,
            requestedAt: new Date().toISOString(),
            status: 'PENDING',
            type: activeTab,
            color: getPartColor(p.partNumber)
        };
        await db.addRequest(newReq);
    }
    
    refresh();
    setPartsList([]);
    setFormContext({ ...formContext, reason: '' }); 
    alert('Requests Submitted');
  };

  const handleUpdateStatus = async (id: string, status: RequestPart['status']) => {
    if (['Analyst', 'Supervisor', 'Manager', 'Admin'].includes(user.role)) {
       await db.updateRequest(id, { status, processedBy: user.fullName });
       refresh();
    } else {
      alert('Permission Denied');
    }
  };

  const handleExport = (type: 'LINE' | 'REPAIR') => {
      let data = requests.filter(r => r.type === type);
      if (startDate) data = data.filter(r => r.requestedAt.split('T')[0] >= startDate);
      if (endDate) data = data.filter(r => r.requestedAt.split('T')[0] <= endDate);
      db.exportData(data, `SupplyParts_${type}_Requests`);
  };

  const handleAddLine = () => {
      if(!canManageLines) return alert("Permission Denied");
      const name = prompt("Enter new Line name:");
      if(name) {
          db.addLine(name);
          setLines([...db.getLines()]);
      }
  };

  const handleRemoveLine = () => {
      if(!canManageLines) return alert("Permission Denied");
      if(!formContext.line) return;
      if(confirm(`Remove ${formContext.line}?`)) {
          db.removeLine(formContext.line);
          setLines([...db.getLines()]);
          setFormContext({...formContext, line: ''});
      }
  };

  const filteredQueue = requests.filter(r => r.type === activeTab);

  const getStatusBadge = (status: RequestPart['status']) => {
      switch(status) {
          case 'APPROVED': return 'bg-green-500/20 text-green-500';
          case 'UNAVAILABLE': return 'bg-yellow-500/20 text-yellow-500';
          case 'MISSING_PART': return 'bg-red-500/20 text-red-500';
          default: return 'bg-slate-700 text-slate-300';
      }
  };

  return (
    <div className="flex flex-col min-h-screen pb-10">
       <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
             <button onClick={onBack} className="p-2 bg-slate-800 rounded-full hover:bg-slate-700">
               <ArrowLeft />
             </button>
             <h2 className="text-2xl font-bold">Supply Parts (零件供应)</h2>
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
             <button onClick={() => handleExport('LINE')} className="bg-purple-600 px-3 py-1.5 rounded hover:bg-purple-700 text-xs font-bold flex gap-1">
               <Download size={14} /> Line
             </button>
             <button onClick={() => handleExport('REPAIR')} className="bg-orange-600 px-3 py-1.5 rounded hover:bg-orange-700 text-xs font-bold flex gap-1">
               <Download size={14} /> Repair
             </button>
           </div>
      </div>

      <div className="flex gap-4 mb-6 border-b border-slate-700 pb-1">
        <button onClick={() => setActiveTab('LINE')} className={`px-4 py-2 border-b-2 ${activeTab === 'LINE' ? 'border-blue-500 text-blue-400' : 'border-transparent text-slate-400'}`}>Line Request</button>
        <button onClick={() => setActiveTab('REPAIR')} className={`px-4 py-2 border-b-2 ${activeTab === 'REPAIR' ? 'border-blue-500 text-blue-400' : 'border-transparent text-slate-400'}`}>Repair Request</button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700">
           <h3 className="text-lg font-bold mb-4">New Request ({activeTab})</h3>
           <form onSubmit={handleSubmit} className="space-y-4">
             {activeTab === 'REPAIR' && (
                <input className="w-full bg-slate-900 p-2 rounded border border-slate-600" placeholder="VIN Number" value={formContext.vin} onChange={e => setFormContext({...formContext, vin: e.target.value})} required />
             )}
             {activeTab === 'LINE' && (
                <div className="flex gap-2">
                    <select 
                        className="flex-1 bg-slate-900 p-2 rounded border border-slate-600" 
                        value={formContext.line} 
                        onChange={e => setFormContext({...formContext, line: e.target.value})} 
                        required
                    >
                        <option value="">Select Line/Station</option>
                        {lines.map(l => <option key={l} value={l}>{l}</option>)}
                    </select>
                    {canManageLines && (
                        <>
                            <button type="button" onClick={handleAddLine} className="p-2 bg-slate-700 rounded hover:bg-slate-600"><Plus size={16}/></button>
                            <button type="button" onClick={handleRemoveLine} className="p-2 bg-slate-700 rounded hover:text-red-400"><Trash size={16}/></button>
                        </>
                    )}
                </div>
             )}
             
             <div className="bg-slate-900/50 p-3 rounded border border-slate-700">
                 <h4 className="text-sm font-bold mb-2">Parts List</h4>
                 {partsList.map((p, i) => (
                     <div key={i} className="flex justify-between text-sm bg-slate-800 p-1 mb-1 rounded">
                         <span>{p.partNumber} - {p.partName} (x{p.quantity})</span>
                         <button type="button" onClick={() => removePartFromList(i)} className="text-red-400"><Trash size={14}/></button>
                     </div>
                 ))}
                 <div className="space-y-2 mt-2 pt-2 border-t border-slate-700">
                    <input className="w-full bg-slate-900 p-2 rounded border border-slate-600 text-sm" placeholder="Part Number" value={currentPart.partNumber} onChange={e => setCurrentPart({...currentPart, partNumber: e.target.value.toUpperCase()})} />
                    <input className="w-full bg-slate-900 p-2 rounded border border-slate-600 text-sm" placeholder="Part Name" value={currentPart.partName} onChange={e => setCurrentPart({...currentPart, partName: e.target.value})} />
                    <div className="flex gap-2">
                        <input className="w-20 bg-slate-900 p-2 rounded border border-slate-600 text-sm" type="number" placeholder="Qty" value={currentPart.quantity} onChange={e => setCurrentPart({...currentPart, quantity: parseInt(e.target.value)})} min={1} />
                        <button type="button" onClick={addPartToList} className="flex-1 bg-blue-600 hover:bg-blue-700 rounded text-sm font-bold flex items-center justify-center gap-1">
                            <Plus size={14} /> Add Part
                        </button>
                    </div>
                 </div>
             </div>

             <textarea className="w-full bg-slate-900 p-2 rounded border border-slate-600" placeholder="Reason" value={formContext.reason} onChange={e => setFormContext({...formContext, reason: e.target.value})} required />
             
             <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 py-3 rounded font-bold text-white shadow-lg">Submit All Requests</button>
           </form>
        </div>

        <div className="col-span-2 bg-slate-900 rounded-xl border border-slate-800 flex flex-col">
           <div className="p-4 border-b border-slate-800 bg-slate-800/50 flex justify-between">
              <h3 className="font-bold">Requests Queue ({activeTab})</h3>
              <div className="text-xs text-slate-400">Total: {filteredQueue.length}</div>
           </div>
           <div className="flex-1 overflow-auto p-4 space-y-3">
             {filteredQueue.map(req => (
               <div key={req.id} className="bg-slate-800 p-4 rounded border border-slate-700 flex justify-between items-center">
                 <div>
                   <div className="flex items-center gap-2">
                      <span className={`text-xs px-2 py-0.5 rounded ${req.type === 'LINE' ? 'bg-purple-500/20 text-purple-400' : 'bg-orange-500/20 text-orange-400'}`}>{req.type}</span>
                      <span className="font-bold">{req.partNumber}</span>
                      <span className="text-xs text-slate-400">({req.color})</span>
                   </div>
                   <div className="text-sm mt-1">{req.partName} (Qty: {req.quantity})</div>
                   <div className="text-xs text-slate-500 mt-1">
                       Req by: {req.requester} | {new Date(req.requestedAt).toLocaleDateString()}
                       {req.processedBy && <span className="ml-2 text-blue-400">• By: {req.processedBy}</span>}
                   </div>
                 </div>
                 
                 <div className="flex items-center gap-2">
                   <div className={`px-3 py-1 rounded text-xs font-bold ${getStatusBadge(req.status)}`}>
                     {req.status}
                   </div>
                   {req.status === 'PENDING' && (
                     <div className="flex gap-1">
                        <button onClick={() => handleUpdateStatus(req.id, 'APPROVED')} className="bg-green-600 hover:bg-green-700 text-white p-2 rounded" title="Approve">
                            <CheckCircle size={16}/>
                        </button>
                        <button onClick={() => handleUpdateStatus(req.id, 'UNAVAILABLE')} className="bg-yellow-600 hover:bg-yellow-700 text-white p-2 rounded" title="Unavailable">
                            <AlertTriangle size={16}/>
                        </button>
                        <button onClick={() => handleUpdateStatus(req.id, 'MISSING_PART')} className="bg-red-600 hover:bg-red-700 text-white p-2 rounded" title="Missing Part">
                            <XCircle size={16}/>
                        </button>
                     </div>
                   )}
                 </div>
               </div>
             ))}
           </div>
        </div>
      </div>
    </div>
  );
}