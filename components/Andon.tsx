import React, { useState, useEffect } from 'react';
import { User, ProductionBatch } from '../types';
import { db } from '../services/mockSupabase';
import { ArrowLeft, Layers, MinusCircle } from 'lucide-react';

interface Props {
  user: User;
  onBack: () => void;
}

export default function Andon({ user, onBack }: Props) {
  // Uses the same data source as KPI
  const [batches, setBatches] = useState<ProductionBatch[]>([]);

  useEffect(() => {
    const fetchBatches = async () => {
        const data = await db.getBatches();
        setBatches(data);
    };
    fetchBatches();
    const interval = setInterval(fetchBatches, 5000);
    return () => clearInterval(interval);
  }, []);

  // Permission Check for Interaction
  const canUpdateProgress = user.role === 'Admin' || user.permissions.includes('UPDATE_BATCH_PROGRESS');

  // Allow interaction if user is on this screen, following permission logic
  // The route itself is protected by 'ANDON', but we'll also allow decrementing here.
  const handleDecrementBatch = async (batch: ProductionBatch, color: string) => {
      if (!canUpdateProgress) return; // Silent fail or show alert? Silent for big screen, button visual feedback handled below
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
      const subBtnClass = colorTheme === 'green' 
        ? 'bg-green-500/20 hover:bg-green-500/30 text-green-300 border-green-500/50' 
        : 'bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border-blue-500/50';

      return (
        <div className={`rounded-xl border shadow-[0_0_25px] bg-slate-900 p-6 relative overflow-hidden flex flex-col h-full ${themeClass}`}>
            <div className="absolute top-0 right-0 p-2 opacity-10"><Layers size={200} /></div>
            
            {/* Header */}
            <div className="flex justify-between items-center mb-6 relative z-10">
                 <h3 className={`text-4xl font-bold drop-shadow-[0_0_10px] ${textClass}`}>{line} Production (生产)</h3>
            </div>

            {/* Active Batch */}
            <div className="space-y-4 relative z-10 flex-1">
                 {activeBatch ? (
                     <div className="bg-slate-800/80 p-6 rounded-xl border border-slate-600 shadow-2xl">
                         <div className="flex justify-between items-end border-b border-slate-600 pb-4 mb-4">
                            <div>
                                <div className="text-slate-400 text-sm uppercase tracking-wider mb-1">Active Batch (当前批次)</div>
                                <div className="text-white font-bold text-5xl">{activeBatch.name}</div>
                            </div>
                            <div className={`font-mono font-bold text-7xl drop-shadow-lg ${textClass}`}>{activeBatch.totalQty}</div>
                         </div>
                         
                         <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                             {Object.entries(activeBatch.colors).filter(([k,v]) => (v as number) > 0).map(([k,v]) => (
                                 <div key={k} className="flex flex-col gap-2 bg-slate-900 p-4 rounded-lg border border-slate-700">
                                     <div className="flex justify-between items-center text-lg font-bold text-slate-300">
                                         <span>{k}</span>
                                         <span className="text-white text-2xl">{v}</span>
                                     </div>
                                     <button 
                                         onClick={() => handleDecrementBatch(activeBatch, k)}
                                         disabled={!canUpdateProgress}
                                         className={`w-full rounded py-3 font-bold text-sm flex items-center justify-center gap-2 transition-all border shadow-lg ${subBtnClass} ${!canUpdateProgress ? 'opacity-50 cursor-not-allowed' : ''}`}
                                     >
                                         <MinusCircle size={20} /> Finish 1
                                     </button>
                                 </div>
                             ))}
                         </div>
                     </div>
                 ) : (
                     <div className="text-slate-500 text-3xl italic py-20 text-center bg-slate-800/30 rounded-xl border border-slate-700">No active batch (无活动批次)</div>
                 )}
            </div>

            {/* Upcoming Batch (Next) */}
            <div className="mt-6 pt-6 border-t border-slate-800 relative z-10">
                <div className="text-slate-400 text-lg uppercase font-bold mb-4 flex justify-between">
                    <span>Next Batch (下一批)</span>
                    <span>Queue: {upcomingBatches.length}</span>
                </div>
                {nextBatch ? (
                    <div className="bg-slate-800/60 p-4 rounded-lg border border-slate-700">
                        <div className="flex justify-between items-center mb-2">
                            <span className="font-bold text-white text-3xl">{nextBatch.name}</span>
                            <span className="font-mono text-slate-300 text-2xl">{nextBatch.totalQty} Cars</span>
                        </div>
                        <div className="text-sm text-slate-400 mb-3">Models: {nextBatch.models.join(', ')}</div>
                        <div className="flex flex-wrap gap-2">
                             {Object.entries(nextBatch.colors).filter(([k,v]) => (v as number) > 0).map(([k,v]) => (
                                 <span key={k} className="bg-slate-900 text-slate-300 px-3 py-1 rounded text-sm border border-slate-700 font-bold">{k}: {v}</span>
                             ))}
                        </div>
                    </div>
                ) : (
                    <div className="text-slate-600 text-xl italic">None scheduled.</div>
                )}
            </div>
        </div>
      );
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 pb-10">
       <div className="flex items-center justify-between mb-8 p-4">
          <div className="flex items-center gap-4">
            <button onClick={onBack} className="p-3 bg-slate-800 rounded-full hover:bg-slate-700 transition">
                <ArrowLeft size={24} />
            </button>
            <h2 className="text-4xl font-bold text-white">Andon System (安灯系统)</h2>
          </div>
          <div className="px-4 py-2 bg-slate-900 rounded border border-slate-700 animate-pulse text-red-500 font-bold">
              LIVE PRODUCTION
          </div>
      </div>
      
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-8 px-4 pb-8">
          {renderBatchCard('B-Line', 'green')}
          {renderBatchCard('P-Line', 'blue')}
      </div>
    </div>
  );
}