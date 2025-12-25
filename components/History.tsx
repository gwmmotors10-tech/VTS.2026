import React, { useState, useEffect } from 'react';
import { User, HistoryCategory, ReworkSession, RequestPart, ProductionBatch, HistoryLog } from '../types';
import { db } from '../services/mockSupabase';
import { ArrowLeft, Download } from 'lucide-react';

interface Props {
  user: User;
  onBack: () => void;
}

const TABS: { id: HistoryCategory | 'ALL' | 'KPI_PRODUCTION', label: string }[] = [
  { id: 'ALL', label: 'All Logs' },
  { id: 'BOX_REPAIR', label: 'Box Repair' },
  { id: 'PARKING', label: 'Parking' },
  { id: 'FAST_REPAIR', label: 'Fast Repair' },
  { id: 'REWORKERS', label: 'Reworkers' },
  { id: 'SUPPLY_PARTS', label: 'Supply Parts' },
  { id: 'KPI_PRODUCTION', label: 'Production (KPI)' }
];

export default function History({ onBack }: Props) {
  const [history, setHistory] = useState<HistoryLog[]>([]);
  const [reworks, setReworks] = useState<ReworkSession[]>([]);
  const [requests, setRequests] = useState<RequestPart[]>([]);
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [activeTab, setActiveTab] = useState<HistoryCategory | 'ALL' | 'KPI_PRODUCTION'>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    const loadData = async () => {
        setLoading(true);
        const [h, rw, rq, b] = await Promise.all([
            db.getHistory(),
            db.getReworks(),
            db.getRequests(),
            db.getBatches()
        ]);
        setHistory(h);
        setReworks(rw);
        setRequests(rq);
        setBatches(b);
        setLoading(false);
    };
    loadData();
  }, []);

  const checkDate = (dateStr: string) => {
      const d = dateStr.split('T')[0];
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      return true;
  };

  const handleExport = () => {
    // Basic export for current view
    if (activeTab === 'REWORKERS') db.exportData(reworks.filter(r => checkDate(r.startTime)), 'Reworkers_History');
    else if (activeTab === 'SUPPLY_PARTS') db.exportData(requests.filter(r => checkDate(r.requestedAt)), 'SupplyParts_History');
    else if (activeTab === 'KPI_PRODUCTION') {
        const data = batches
            .filter(b => checkDate(b.createdAt))
            .map(b => ({
                BatchName: b.name,
                Line: b.line,
                Status: b.status,
                Models: b.models.join(', '),
                FinalQtyRemaining: b.totalQty,
                OriginalColorsBreakdown: JSON.stringify(b.colors),
                StartedAt: b.createdAt,
                FinishedAt: b.completedAt || 'In Progress/Pending'
            }));
        db.exportData(data, 'KPI_Production_History');
    }
    else db.exportData(history.filter(h => checkDate(h.date)), 'Logs_History');
  };

  const renderContent = () => {
      if (activeTab === 'REWORKERS') {
          const filteredReworks = reworks.filter(r => checkDate(r.startTime));
          return (
            <table className="w-full text-left border-collapse">
               <thead className="bg-slate-800 sticky top-0 z-10">
                  <tr>
                     <th className="p-4 border-b border-slate-700">Start Time</th>
                     <th className="p-4 border-b border-slate-700">End Time</th>
                     <th className="p-4 border-b border-slate-700">VIN</th>
                     <th className="p-4 border-b border-slate-700">User</th>
                     <th className="p-4 border-b border-slate-700">Qnty Issues</th>
                     <th className="p-4 border-b border-slate-700">Status</th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-slate-800">
                  {filteredReworks.map(r => (
                    <tr key={r.id} className="hover:bg-slate-800/50">
                       <td className="p-4 text-slate-400 text-sm">{new Date(r.startTime).toLocaleString()}</td>
                       <td className="p-4 text-slate-400 text-sm">{r.endTime ? new Date(r.endTime).toLocaleString() : '-'}</td>
                       <td className="p-4 font-mono text-blue-400">{r.vin}</td>
                       <td className="p-4">{r.user}</td>
                       <td className="p-4 font-bold text-center">{r.defectsCount}</td>
                       <td className="p-4 text-xs">{r.status}</td>
                    </tr>
                  ))}
               </tbody>
            </table>
          );
      }

      if (activeTab === 'SUPPLY_PARTS') {
          const filteredRequests = requests.filter(r => checkDate(r.requestedAt));
          return (
            <table className="w-full text-left border-collapse">
               <thead className="bg-slate-800 sticky top-0 z-10">
                  <tr>
                     <th className="p-4 border-b border-slate-700">Request Date</th>
                     <th className="p-4 border-b border-slate-700">Approval Date</th>
                     <th className="p-4 border-b border-slate-700">Type</th>
                     <th className="p-4 border-b border-slate-700">Part</th>
                     <th className="p-4 border-b border-slate-700">Qty</th>
                     <th className="p-4 border-b border-slate-700">Status</th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-slate-800">
                  {filteredRequests.map(r => (
                    <tr key={r.id} className="hover:bg-slate-800/50">
                       <td className="p-4 text-slate-400 text-sm">{new Date(r.requestedAt).toLocaleString()}</td>
                       <td className="p-4 text-slate-400 text-sm">{r.approvedAt ? new Date(r.approvedAt).toLocaleString() : '-'}</td>
                       <td className="p-4 text-xs">{r.type}</td>
                       <td className="p-4">{r.partNumber}</td>
                       <td className="p-4">{r.quantity}</td>
                       <td className="p-4">
                           <span className={`px-2 py-1 rounded text-xs ${r.status === 'APPROVED' ? 'bg-green-900 text-green-300' : 'bg-yellow-900 text-yellow-300'}`}>
                               {r.status}
                           </span>
                       </td>
                    </tr>
                  ))}
               </tbody>
            </table>
          );
      }

      if (activeTab === 'KPI_PRODUCTION') {
          const filteredBatches = batches.filter(b => checkDate(b.createdAt));
          return (
            <table className="w-full text-left border-collapse">
               <thead className="bg-slate-800 sticky top-0 z-10">
                  <tr>
                     <th className="p-4 border-b border-slate-700">Created At</th>
                     <th className="p-4 border-b border-slate-700">Completed At</th>
                     <th className="p-4 border-b border-slate-700">Batch Name</th>
                     <th className="p-4 border-b border-slate-700">Line</th>
                     <th className="p-4 border-b border-slate-700">Status</th>
                     <th className="p-4 border-b border-slate-700">Models</th>
                     <th className="p-4 border-b border-slate-700">Qty Rem.</th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-slate-800">
                  {filteredBatches.map(b => (
                    <tr key={b.id} className="hover:bg-slate-800/50">
                       <td className="p-4 text-slate-400 text-sm">{new Date(b.createdAt).toLocaleString()}</td>
                       <td className="p-4 text-slate-400 text-sm">{b.completedAt ? new Date(b.completedAt).toLocaleString() : '-'}</td>
                       <td className="p-4 font-bold">{b.name}</td>
                       <td className="p-4">{b.line}</td>
                       <td className="p-4">
                           <span className={`px-2 py-1 rounded text-xs font-bold ${b.status === 'ACTIVE' ? 'bg-green-900 text-green-300' : b.status === 'UPCOMING' ? 'bg-blue-900 text-blue-300' : 'bg-slate-700 text-slate-400'}`}>
                               {b.status}
                           </span>
                       </td>
                       <td className="p-4 text-xs">{b.models.join(', ')}</td>
                       <td className="p-4 text-sm font-mono">{b.totalQty}</td>
                    </tr>
                  ))}
               </tbody>
            </table>
          );
      }

      // Default Logs View
      const filteredHistory = history.filter(log => {
        const matchesTab = activeTab === 'ALL' || log.category === activeTab;
        return matchesTab && checkDate(log.date);
      });

      return (
        <table className="w-full text-left border-collapse">
            <thead className="bg-slate-800 sticky top-0 z-10">
                <tr>
                    <th className="p-4 border-b border-slate-700">Date/Time</th>
                    <th className="p-4 border-b border-slate-700">User</th>
                    <th className="p-4 border-b border-slate-700">VIN</th>
                    <th className="p-4 border-b border-slate-700">Module</th>
                    <th className="p-4 border-b border-slate-700">Action</th>
                    <th className="p-4 border-b border-slate-700">Details</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
                {filteredHistory.map(log => (
                <tr key={log.id} className="hover:bg-slate-800/50">
                    <td className="p-4 text-slate-400 font-mono text-sm whitespace-nowrap">{new Date(log.date).toLocaleString()}</td>
                    <td className="p-4 font-bold">{log.user}</td>
                    <td className="p-4 font-mono text-blue-400">{log.vin}</td>
                    <td className="p-4"><span className="text-xs bg-slate-700 px-2 py-1 rounded">{log.category}</span></td>
                    <td className="p-4">
                        <span className="font-bold text-sm text-slate-300">{log.action}</span>
                    </td>
                    <td className="p-4 text-slate-400">{log.details}</td>
                </tr>
                ))}
            </tbody>
        </table>
      );
  };
  
  if (loading) return <div className="p-10 text-white text-center">Loading History...</div>;

  return (
    <div className="flex flex-col min-h-screen pb-10">
       <div className="flex items-center justify-between mb-6">
         <div className="flex items-center gap-4">
            <button onClick={onBack} className="p-2 bg-slate-800 rounded-full hover:bg-slate-700">
              <ArrowLeft />
            </button>
            <h2 className="text-2xl font-bold">System History (历史记录)</h2>
         </div>
         <div className="flex items-center gap-3">
            <div className="flex items-center bg-slate-800 rounded border border-slate-700 p-1">
               <span className="text-xs text-slate-400 px-2">From:</span>
               <input 
                  type="date" 
                  className="bg-transparent text-white p-1 text-sm outline-none"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
               />
               <span className="text-xs text-slate-400 px-2">To:</span>
               <input 
                  type="date" 
                  className="bg-transparent text-white p-1 text-sm outline-none"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
               />
            </div>
            <button onClick={handleExport} className="flex items-center gap-2 bg-green-600 px-4 py-2 rounded hover:bg-green-700 font-bold">
              <Download size={18} /> Export XLSX
            </button>
         </div>
      </div>

      <div className="flex border-b border-slate-700 mb-6 overflow-x-auto">
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-4 py-3 font-medium text-sm transition-colors whitespace-nowrap ${
              activeTab === tab.id 
                ? 'border-b-2 border-blue-500 text-blue-400' 
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
         <div className="overflow-auto h-full">
            {renderContent()}
         </div>
      </div>
    </div>
  );
}