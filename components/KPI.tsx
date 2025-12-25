import React, { useState, useMemo, useEffect } from 'react';
import { User, ProductionBatch, COLORS, CAR_MODELS, RequestPart, ReworkSession, ParkingSpot } from '../types';
import { db } from '../services/mockSupabase';
import { ArrowLeft, Download, Filter, Plus, Layers, X, PlayCircle, MinusCircle, ChevronRight, Edit, Trash2 } from 'lucide-react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';

interface Props {
  user: User;
  onBack: () => void;
}

const BATCH_COLORS = ['SUN GOLD BLACK', 'HAMILTON WHITE', 'NEBULA GREY', 'AYERS GREY', 'ATLANTIS BLUE', 'KU GREY'];

export default function KPI({ user, onBack }: Props) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  // Permission Checks
  const canManageQueue = user.role === 'Admin' || user.permissions.includes('MANAGE_BATCH_QUEUE');
  const canUpdateProgress = user.role === 'Admin' || user.permissions.includes('UPDATE_BATCH_PROGRESS');

  // Batch State
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [showBatchModal, setShowBatchModal] = useState<false | 'B-Line' | 'P-Line'>(false);
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null); // If set, we are editing, not adding
  
  const [showQueueModal, setShowQueueModal] = useState<false | 'B-Line' | 'P-Line'>(false);

  const [batchForm, setBatchForm] = useState<{
      name: string,
      models: string[],
      colors: Record<string, number>,
      newColor: string,
      newModel: string,
      totalQty: number,
      isCurrent: boolean
  }>({
      name: '',
      models: [CAR_MODELS[0]],
      colors: BATCH_COLORS.reduce((acc, c) => ({...acc, [c]: 0}), {}),
      newColor: '',
      newModel: '',
      totalQty: 0,
      isCurrent: false
  });

  const [requests, setRequests] = useState<RequestPart[]>([]);
  const [reworks, setReworks] = useState<ReworkSession[]>([]);
  const [spots, setSpots] = useState<ParkingSpot[]>([]);
  const [reworkers, setReworkers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  // Load Data
  useEffect(() => {
    const loadData = async () => {
        setLoading(true);
        const [b, r, rw, s1, s2, u] = await Promise.all([
            db.getBatches(),
            db.getRequests(),
            db.getReworks(),
            db.getSpots('BOX_REPAIR'),
            db.getSpots('PARKING'),
            db.getUsers()
        ]);
        setBatches(b);
        setRequests(r);
        setReworks(rw);
        setSpots([...s1, ...s2]);
        setReworkers(u.filter(user => user.role === 'Reworker'));
        setLoading(false);
    };
    loadData();
  }, []);

  // Filter Data based on date range
  const filteredRequests = useMemo(() => {
    return requests.filter(r => {
       const d = r.requestedAt.split('T')[0];
       return (!startDate || d >= startDate) && (!endDate || d <= endDate);
    });
  }, [requests, startDate, endDate]);

  const filteredReworks = useMemo(() => {
    return reworks.filter(r => {
        const d = r.startTime.split('T')[0];
        return (!startDate || d >= startDate) && (!endDate || d <= endDate);
    });
  }, [reworks, startDate, endDate]);


  // 1. Defects Finished by Shop
  const defectsByShop = useMemo(() => {
    const data: Record<string, number> = {};
    filteredReworks.forEach(r => {
        if(r.status === 'COMPLETED') {
            data[r.shop] = (data[r.shop] || 0) + r.defectsCount;
        }
    });
    return Object.entries(data).map(([name, count]) => ({ name, count }));
  }, [filteredReworks]);

  // 2. Priority Cars
  const priorityPending = spots.filter(s => s.priority && s.vin).length;
  const priorityFinished = 12; // Mock
  const priorityData = [
      { name: 'Pending', value: priorityPending },
      { name: 'Finished', value: priorityFinished }
  ];

  // 3. Reworkers Online
  const reworkersOnline = reworkers.filter(u => u.reworkerStatus === 'ONLINE').length;

  // 4. Pareto Top 5 Part Numbers
  const paretoParts = useMemo(() => {
      const counts: Record<string, number> = {};
      filteredRequests.forEach(r => {
          counts[r.partNumber] = (counts[r.partNumber] || 0) + r.quantity;
      });
      return Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, count]) => ({ name, count }));
  }, [filteredRequests]);

  // 5. Approved vs Finished Requests
  const reqApproved = filteredRequests.filter(r => r.status === 'APPROVED').length;
  const reqFinished = filteredRequests.filter(r => r.status === 'COMPLETED').length; 
  const reqCompareData = [
      { name: 'Approved', count: reqApproved },
      { name: 'Finished', count: reqFinished }
  ];

  // 6. Pareto Top 3 Lines (Request) - Changed to BarChart Pareto
  const paretoLines = useMemo(() => {
      const counts: Record<string, number> = {};
      filteredRequests.filter(r => r.type === 'LINE' && r.line).forEach(r => {
          counts[r.line!] = (counts[r.line!] || 0) + 1;
      });
      return Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name, count]) => ({ name, count }));
  }, [filteredRequests]);

  // Banner Data - Last 5 Approved Requests
  const bannerRequests = useMemo(() => {
      return requests
        .filter(r => r.status === 'APPROVED')
        .sort((a, b) => {
            const dateA = new Date(a.approvedAt || a.requestedAt).getTime();
            const dateB = new Date(b.approvedAt || b.requestedAt).getTime();
            return dateB - dateA;
        })
        .slice(0, 5);
  }, [requests]);

  const handleExport = () => {
     const summary = [
        ...defectsByShop.map(d => ({ Metric: `Defects ${d.name}`, Value: d.count })),
        { Metric: 'Priority Pending', Value: priorityPending },
        { Metric: 'Priority Finished', Value: priorityFinished },
        { Metric: 'Reworkers Online', Value: reworkersOnline },
        ...paretoParts.map(d => ({ Metric: `Part ${d.name}`, Value: d.count })),
     ];
     db.exportData(summary, 'KPI_Detailed_Summary');
  };

  // --- Batch Logic ---

  const initBatchForm = (existing?: ProductionBatch) => {
      if (existing) {
          setBatchForm({
              name: existing.name,
              models: existing.models,
              colors: { ...existing.colors },
              newColor: '',
              newModel: '',
              totalQty: existing.totalQty,
              isCurrent: existing.status === 'ACTIVE'
          });
          setEditingBatchId(existing.id);
      } else {
          setBatchForm({
              name: '',
              models: [CAR_MODELS[0]],
              colors: BATCH_COLORS.reduce((acc, c) => ({...acc, [c]: 0}), {}),
              newColor: '',
              newModel: '',
              totalQty: 0,
              isCurrent: false
          });
          setEditingBatchId(null);
      }
  };

  const handleOpenBatch = (line: 'B-Line' | 'P-Line') => {
      if (!canManageQueue) return alert("You do not have permission to manage batch queues.");
      initBatchForm();
      setShowBatchModal(line);
  };

  const handleEditBatch = (batch: ProductionBatch) => {
      if (!canManageQueue) return alert("Permission Denied.");
      initBatchForm(batch);
      setShowBatchModal(batch.line);
      setShowQueueModal(false); // Close queue list if open
  };

  const handleDeleteBatch = async (batch: ProductionBatch) => {
      if (!canManageQueue) return alert("Permission Denied.");
      if (confirm(`Delete batch ${batch.name}?`)) {
          await db.deleteBatch(batch.id);
          const updated = await db.getBatches();
          setBatches(updated);
      }
  };

  const updateColorQty = (color: string, qty: number) => {
      const newColors = { ...batchForm.colors, [color]: qty };
      const total = Object.values(newColors).reduce((a: number, b: number) => a + b, 0);
      setBatchForm({ ...batchForm, colors: newColors, totalQty: total });
  };

  const addCustomColor = () => {
      if(!batchForm.newColor) return;
      setBatchForm({
          ...batchForm,
          colors: { ...batchForm.colors, [batchForm.newColor.toUpperCase()]: 0 },
          newColor: ''
      });
  };

  const addCustomModel = () => {
      if(!batchForm.newModel) return;
      if(!batchForm.models.includes(batchForm.newModel)) {
          setBatchForm({
              ...batchForm,
              models: [...batchForm.models, batchForm.newModel],
              newModel: ''
          });
      }
  };

  const removeModel = (modelToRemove: string) => {
      setBatchForm({
          ...batchForm,
          models: batchForm.models.filter(m => m !== modelToRemove)
      });
  };

  const submitBatch = async () => {
      if(!showBatchModal) return;
      if(!batchForm.name) return alert("Please enter a batch name.");
      if(batchForm.totalQty === 0) return alert("Total quantity cannot be 0.");

      if (editingBatchId) {
          // Update Existing
          await db.updateBatch(editingBatchId, {
              name: batchForm.name,
              totalQty: batchForm.totalQty,
              models: batchForm.models,
              colors: batchForm.colors,
              status: batchForm.isCurrent ? 'ACTIVE' : 'UPCOMING'
          });
      } else {
          // Create New
          const newBatch: ProductionBatch = {
              id: Math.random().toString(36),
              name: batchForm.name,
              line: showBatchModal,
              totalQty: batchForm.totalQty,
              models: batchForm.models,
              colors: batchForm.colors,
              createdAt: new Date().toISOString(),
              status: batchForm.isCurrent ? 'ACTIVE' : 'UPCOMING'
          };
          await db.addBatch(newBatch);
      }
      
      const updated = await db.getBatches();
      setBatches(updated);
      setShowBatchModal(false);
      setEditingBatchId(null);
  };

  const handleDecrementBatch = async (batch: ProductionBatch, color: string) => {
      if (!canUpdateProgress) return alert("You do not have permission to update production progress.");
      await db.decrementBatchQty(batch.id, color);
      const updated = await db.getBatches();
      setBatches(updated);
  };

  const renderBatchCard = (line: 'B-Line' | 'P-Line', colorTheme: 'green' | 'blue') => {
      const activeBatch = batches.find(b => b.line === line && b.status === 'ACTIVE');
      const upcomingBatches = batches.filter(b => b.line === line && b.status === 'UPCOMING')
          .sort((a,b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      const nextBatch = upcomingBatches.length > 0 ? upcomingBatches[0] : null;

      const themeClass = colorTheme === 'green' ? 'border-green-500 shadow-green-900/30' : 'border-blue-500 shadow-blue-900/30';
      const textClass = colorTheme === 'green' ? 'text-green-500' : 'text-blue-500';
      const btnClass = colorTheme === 'green' ? 'bg-green-600 hover:bg-green-500' : 'bg-blue-600 hover:bg-blue-500';
      const glowClass = colorTheme === 'green' ? 'shadow-green-900/50' : 'shadow-blue-900/50';
      
      const subBtnClass = colorTheme === 'green' 
        ? 'bg-green-500/20 hover:bg-green-500/30 text-green-300 border-green-500/50' 
        : 'bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border-blue-500/50';

      return (
        <div className={`rounded-xl border shadow-[0_0_15px] bg-slate-900 p-4 relative overflow-hidden flex flex-col h-full ${themeClass}`}>
            <div className="absolute top-0 right-0 p-2 opacity-10"><Layers size={100} /></div>
            
            {/* Header */}
            <div className="flex justify-between items-center mb-4 relative z-10">
                 <h3 className={`text-2xl font-bold drop-shadow-[0_0_5px] ${textClass}`}>{line} Production</h3>
                 {canManageQueue && (
                    <div className="flex gap-2">
                         <button onClick={() => setShowQueueModal(line)} className="bg-slate-700 hover:bg-slate-600 text-white px-3 py-1 rounded text-sm font-bold border border-slate-600">
                             Queue ({upcomingBatches.length})
                         </button>
                         <button onClick={() => handleOpenBatch(line)} className={`${btnClass} text-white px-3 py-1 rounded text-sm font-bold shadow-lg ${glowClass}`}>
                             + Add Batch
                         </button>
                     </div>
                 )}
            </div>

            {/* Active Batch */}
            <div className="space-y-4 relative z-10 flex-1">
                 {activeBatch ? (
                     <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700">
                         <div className="flex justify-between items-end border-b border-slate-600 pb-2 mb-3">
                            <div>
                                <div className="text-slate-400 text-xs uppercase tracking-wider mb-1">Active Batch</div>
                                <div className="text-white font-bold text-3xl flex items-center gap-2">
                                    {activeBatch.name}
                                    {canManageQueue && (
                                        <button onClick={() => handleEditBatch(activeBatch)} className="text-slate-500 hover:text-white"><Edit size={16}/></button>
                                    )}
                                </div>
                            </div>
                            <div className={`font-mono font-bold text-5xl ${textClass}`}>{activeBatch.totalQty}</div>
                         </div>
                         
                         <div className="grid grid-cols-2 gap-3">
                             {Object.entries(activeBatch.colors).filter(([k,v]) => (v as number) > 0).map(([k,v]) => (
                                 <div key={k} className="flex flex-col gap-1 bg-slate-900 p-2 rounded border border-slate-700">
                                     <div className="flex justify-between items-center text-sm font-bold text-slate-300">
                                         <span>{k}</span>
                                         <span className="text-white">{v}</span>
                                     </div>
                                     <button 
                                         onClick={() => handleDecrementBatch(activeBatch, k)}
                                         disabled={!canUpdateProgress}
                                         className={`w-full rounded py-1 font-bold text-xs flex items-center justify-center gap-1 transition-all border ${subBtnClass} ${!canUpdateProgress ? 'opacity-50 cursor-not-allowed' : ''}`}
                                     >
                                         <MinusCircle size={12} /> Finish 1
                                     </button>
                                 </div>
                             ))}
                         </div>
                     </div>
                 ) : (
                     <div className="text-slate-500 text-lg italic py-8 text-center bg-slate-800/30 rounded-xl">No active batch.</div>
                 )}
            </div>

            {/* Upcoming Batch (Next) */}
            <div className="mt-4 pt-4 border-t border-slate-800 relative z-10">
                <div className="text-slate-500 text-xs uppercase font-bold mb-2 flex justify-between">
                    <span>Next Batch (下一批)</span>
                    <button onClick={() => setShowQueueModal(line)} className="text-blue-400 hover:underline">Manage Queue</button>
                </div>
                {nextBatch ? (
                    <div className="bg-slate-800/30 p-3 rounded border border-slate-700/50 opacity-80 group">
                        <div className="flex justify-between items-center mb-1">
                            <span className="font-bold text-slate-300 text-lg">{nextBatch.name}</span>
                            <div className="flex items-center gap-2">
                                <span className="font-mono text-slate-400">{nextBatch.totalQty} Cars</span>
                                {canManageQueue && <button onClick={() => handleEditBatch(nextBatch)} className="text-slate-500 hover:text-blue-400"><Edit size={14} /></button>}
                            </div>
                        </div>
                        <div className="text-xs text-slate-400 mb-2">Models: {nextBatch.models.join(', ')}</div>
                        <div className="flex flex-wrap gap-1">
                             {Object.entries(nextBatch.colors).filter(([k,v]) => (v as number) > 0).map(([k,v]) => (
                                 <span key={k} className="bg-slate-900 text-slate-400 px-1.5 py-0.5 rounded text-[10px] border border-slate-700">{k}: {v}</span>
                             ))}
                        </div>
                    </div>
                ) : (
                    <div className="text-slate-600 text-sm italic">None scheduled.</div>
                )}
            </div>
        </div>
      );
  };

  if (loading) return <div className="p-10 text-white text-center">Loading KPI Data...</div>;

  return (
    <div className="flex flex-col min-h-screen pb-10">
       <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <button onClick={onBack} className="p-2 bg-slate-800 rounded-full hover:bg-slate-700">
                <ArrowLeft />
            </button>
            <h2 className="text-2xl font-bold">Key Performance Indicators (KPI)</h2>
          </div>
          <div className="flex items-center gap-3">
             <div className="flex items-center bg-slate-800 rounded border border-slate-700 p-1">
               <Filter size={14} className="mx-2 text-slate-400"/>
               <input 
                  type="date" 
                  className="bg-transparent text-white p-1 text-sm outline-none"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
               />
               <span className="text-slate-400 px-1">-</span>
               <input 
                  type="date" 
                  className="bg-transparent text-white p-1 text-sm outline-none"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
               />
             </div>
             <button onClick={handleExport} className="bg-green-600 px-3 py-2 rounded hover:bg-green-700 font-bold flex items-center gap-2">
                <Download size={18} /> Export XLSX
             </button>
          </div>
      </div>
      
      {/* Interactive Neon Banner */}
      <div className="mb-8 overflow-hidden rounded-xl border border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.5)] bg-slate-900 relative">
          <div className="absolute inset-0 bg-red-900/10 animate-pulse pointer-events-none"></div>
          <div className="p-4 flex items-center justify-between overflow-x-auto gap-8">
              <div className="whitespace-nowrap font-bold text-red-500 text-lg uppercase tracking-widest drop-shadow-[0_0_5px_rgba(239,68,68,0.8)] px-4 border-r border-red-900">
                  Latest Approved Requests
              </div>
              <div className="flex gap-6 animate-marquee whitespace-nowrap">
                  {bannerRequests.length === 0 && <span className="text-slate-500 italic">No approved requests recently.</span>}
                  {bannerRequests.map(r => (
                      <div key={r.id} className="flex flex-col items-start min-w-[200px] border-r border-red-900/30 pr-6">
                          <span className="text-white font-bold text-sm">{r.partName}</span>
                          <div className="flex gap-2 text-xs">
                              <span className="text-red-400 font-mono">Qty: {r.quantity}</span>
                              <span className="text-red-500 font-bold drop-shadow-[0_0_2px_rgba(239,68,68,1)]">STATUS: APPROVED</span>
                          </div>
                      </div>
                  ))}
              </div>
          </div>
      </div>
      
      {/* Production Batches Banners */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {renderBatchCard('B-Line', 'green')}
          {renderBatchCard('P-Line', 'blue')}
      </div>
      
      {/* KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pb-10">
         
         {/* 1. Defects by Shop */}
         <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-lg">
            <h3 className="font-bold mb-4 text-center">Defects Finished by Shop</h3>
            <div className="h-64">
               <ResponsiveContainer width="100%" height="100%">
                 <BarChart data={defectsByShop}>
                   <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                   <YAxis stroke="#94a3b8" />
                   <Tooltip cursor={{fill: '#334155'}} contentStyle={{backgroundColor: '#1e293b', borderColor: '#334155'}} />
                   <Bar dataKey="count" fill="#ef4444" radius={[4, 4, 0, 0]} />
                 </BarChart>
               </ResponsiveContainer>
            </div>
         </div>

         {/* 2. Priority Cars */}
         <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-lg">
            <h3 className="font-bold mb-4 text-center">Priority Cars Status</h3>
            <div className="h-64">
               <ResponsiveContainer width="100%" height="100%">
                 <PieChart>
                   <Pie data={priorityData} cx="50%" cy="50%" innerRadius={60} outerRadius={80} fill="#8884d8" paddingAngle={5} dataKey="value">
                     {priorityData.map((entry, index) => (
                       <Cell key={`cell-${index}`} fill={index === 0 ? '#ef4444' : '#22c55e'} />
                     ))}
                   </Pie>
                   <Tooltip contentStyle={{backgroundColor: '#1e293b', borderColor: '#334155'}} />
                   <Legend verticalAlign="bottom" height={36}/>
                 </PieChart>
               </ResponsiveContainer>
            </div>
         </div>

         {/* 3. Reworkers Online */}
         <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-lg flex flex-col items-center justify-center">
            <h3 className="font-bold mb-2">Reworkers Online</h3>
            <div className="text-6xl font-bold text-green-500 my-4">{reworkersOnline}</div>
            <p className="text-slate-400 text-sm">Total Registered: {reworkers.length}</p>
         </div>

         {/* 4. Pareto Parts */}
         <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-lg">
            <h3 className="font-bold mb-4 text-center">Top 5 Requested Parts (Pareto)</h3>
            <div className="h-64">
               <ResponsiveContainer width="100%" height="100%">
                 <BarChart data={paretoParts} layout="vertical">
                   <XAxis type="number" stroke="#94a3b8" />
                   <YAxis dataKey="name" type="category" width={100} stroke="#94a3b8" fontSize={10} />
                   <Tooltip cursor={{fill: '#334155'}} contentStyle={{backgroundColor: '#1e293b', borderColor: '#334155'}} />
                   <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                 </BarChart>
               </ResponsiveContainer>
            </div>
         </div>

         {/* 5. Approved vs Finished */}
         <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-lg">
            <h3 className="font-bold mb-4 text-center">Requests: Approved vs Finished</h3>
            <div className="h-64">
               <ResponsiveContainer width="100%" height="100%">
                 <BarChart data={reqCompareData}>
                   <XAxis dataKey="name" stroke="#94a3b8" />
                   <YAxis stroke="#94a3b8" />
                   <Tooltip cursor={{fill: '#334155'}} contentStyle={{backgroundColor: '#1e293b', borderColor: '#334155'}} />
                   <Bar dataKey="count" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                 </BarChart>
               </ResponsiveContainer>
            </div>
         </div>

         {/* 6. Pareto Lines - Changed from Pie to Bar (Pareto) */}
         <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-lg">
            <h3 className="font-bold mb-4 text-center">Top 3 Lines (Requests Pareto)</h3>
             <div className="h-64">
               <ResponsiveContainer width="100%" height="100%">
                 <BarChart data={paretoLines} layout="vertical">
                   <XAxis type="number" stroke="#94a3b8" />
                   <YAxis dataKey="name" type="category" width={100} stroke="#94a3b8" fontSize={10} />
                   <Tooltip cursor={{fill: '#334155'}} contentStyle={{backgroundColor: '#1e293b', borderColor: '#334155'}} />
                   <Bar dataKey="count" fill="#a855f7" radius={[0, 4, 4, 0]} />
                 </BarChart>
               </ResponsiveContainer>
            </div>
         </div>

      </div>

      {/* Batch Form Modal */}
      {showBatchModal && (
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-2xl shadow-2xl overflow-y-auto max-h-[90vh]">
                  <h3 className="text-xl font-bold mb-4 text-white">
                      {editingBatchId ? 'Edit Batch' : 'Add New Batch'} ({showBatchModal})
                  </h3>
                  
                  <div className="mb-4">
                      <label className="block text-sm text-slate-400 mb-1">Batch Name (Reference)</label>
                      <input 
                          className="w-full bg-slate-800 p-2 rounded border border-slate-600 text-white" 
                          placeholder="e.g. Morning Run B1"
                          value={batchForm.name}
                          onChange={e => setBatchForm({...batchForm, name: e.target.value})}
                      />
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                      <div className="space-y-4">
                          <h4 className="font-bold text-slate-300 border-b border-slate-700 pb-1">Included Models</h4>
                          <div className="flex flex-wrap gap-2">
                              {batchForm.models.map(m => (
                                  <span key={m} className="bg-slate-800 pl-2 pr-1 py-1 rounded text-sm border border-slate-600 flex items-center gap-1">
                                      {m}
                                      <button onClick={() => removeModel(m)} className="hover:text-red-400"><X size={12}/></button>
                                  </span>
                              ))}
                          </div>
                          <div className="flex gap-2">
                              <select className="bg-slate-800 p-2 rounded border border-slate-600 text-sm flex-1" value={batchForm.newModel} onChange={e => setBatchForm({...batchForm, newModel: e.target.value})}>
                                  <option value="">Select Model</option>
                                  {CAR_MODELS.map(m => <option key={m}>{m}</option>)}
                              </select>
                              <button onClick={addCustomModel} className="bg-blue-600 px-3 rounded text-sm hover:bg-blue-700">+ Add</button>
                          </div>
                      </div>

                      <div className="space-y-4">
                          <h4 className="font-bold text-slate-300 border-b border-slate-700 pb-1">Color Breakdown</h4>
                          <div className="space-y-2 max-h-48 overflow-y-auto pr-2">
                              {Object.keys(batchForm.colors).map(color => (
                                  <div key={color} className="flex justify-between items-center text-sm">
                                      <span className="text-slate-400">{color}</span>
                                      <input 
                                        type="number" 
                                        className="w-20 bg-slate-800 border border-slate-600 rounded p-1 text-right"
                                        min={0}
                                        value={batchForm.colors[color]}
                                        onChange={e => updateColorQty(color, parseInt(e.target.value) || 0)}
                                      />
                                  </div>
                              ))}
                          </div>
                          <div className="flex gap-2 pt-2 border-t border-slate-800">
                                <input 
                                    className="bg-slate-800 p-2 rounded border border-slate-600 text-sm flex-1"
                                    placeholder="New Color Name"
                                    value={batchForm.newColor}
                                    onChange={e => setBatchForm({...batchForm, newColor: e.target.value})}
                                />
                                <button onClick={addCustomColor} className="bg-purple-600 px-3 rounded text-sm hover:bg-purple-700">+ Add</button>
                          </div>
                      </div>
                  </div>

                  <div className="mt-4 p-4 bg-slate-800/50 rounded border border-slate-700 flex items-center gap-2">
                      <input 
                          type="checkbox" 
                          id="isCurrent" 
                          checked={batchForm.isCurrent}
                          onChange={e => setBatchForm({...batchForm, isCurrent: e.target.checked})}
                          className="w-5 h-5 accent-blue-600"
                      />
                      <label htmlFor="isCurrent" className="text-sm cursor-pointer select-none">
                          Set as <strong>Current Batch</strong> (Start immediately, replacing current active batch)
                      </label>
                  </div>

                  <div className="mt-6 flex justify-between items-center bg-slate-800 p-4 rounded border border-slate-700">
                      <div className="text-xl font-bold">
                          Total Qty: <span className="text-blue-400">{batchForm.totalQty}</span>
                      </div>
                      <div className="flex gap-4">
                          <button onClick={() => setShowBatchModal(false)} className="px-6 py-2 bg-slate-700 rounded hover:bg-slate-600">Cancel</button>
                          <button onClick={submitBatch} className="px-6 py-2 bg-green-600 rounded hover:bg-green-700 font-bold shadow-lg shadow-green-900/50">
                              {editingBatchId ? 'Save Changes' : 'Confirm Batch'}
                          </button>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {/* Queue Management Modal */}
      {showQueueModal && (
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-3xl shadow-2xl overflow-y-auto max-h-[90vh]">
                  <div className="flex justify-between items-center mb-6 border-b border-slate-700 pb-2">
                      <h3 className="text-xl font-bold text-white">Manage Queue ({showQueueModal})</h3>
                      <button onClick={() => setShowQueueModal(false)} className="hover:text-red-400"><X /></button>
                  </div>

                  <div className="space-y-3">
                      {batches
                        .filter(b => b.line === showQueueModal && b.status === 'UPCOMING')
                        .sort((a,b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
                        .map(b => (
                          <div key={b.id} className="bg-slate-800 p-4 rounded-lg border border-slate-700 flex justify-between items-center">
                              <div>
                                  <div className="font-bold text-lg">{b.name}</div>
                                  <div className="text-sm text-slate-400">Models: {b.models.join(', ')} | Qty: {b.totalQty}</div>
                                  <div className="text-xs text-slate-500 mt-1">Created: {new Date(b.createdAt).toLocaleString()}</div>
                              </div>
                              <div className="flex gap-3">
                                  <button 
                                      onClick={() => handleEditBatch(b)}
                                      className="p-2 bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white rounded border border-blue-600/50 transition"
                                  >
                                      <Edit size={16} /> Edit
                                  </button>
                                  <button 
                                      onClick={() => handleDeleteBatch(b)}
                                      className="p-2 bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white rounded border border-red-600/50 transition"
                                  >
                                      <Trash2 size={16} /> Delete
                                  </button>
                              </div>
                          </div>
                      ))}
                      {batches.filter(b => b.line === showQueueModal && b.status === 'UPCOMING').length === 0 && (
                          <div className="text-center py-10 text-slate-500 italic">No upcoming batches in queue.</div>
                      )}
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}