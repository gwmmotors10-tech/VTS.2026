import React, { useState, useEffect, useMemo } from 'react';
import { User, ParkingSpot, SHOPS } from '../types';
import { db } from '../services/mockSupabase';
import { Search, ArrowLeft, Download, Plus, Minus, Edit3, Flag, MapPin, Trash2 } from 'lucide-react';

interface BoxRepairProps {
  user: User;
  onBack: () => void;
  mode?: 'BOX_REPAIR' | 'PARKING';
}

export default function BoxRepair({ user, onBack, mode = 'BOX_REPAIR' }: BoxRepairProps) {
  const [spots, setSpots] = useState<ParkingSpot[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchVin, setSearchVin] = useState('');
  const [highlightedSpotId, setHighlightedSpotId] = useState<string | null>(null);
  const [selectedSpot, setSelectedSpot] = useState<ParkingSpot | null>(null);
  const [allocationForm, setAllocationForm] = useState({
    vin: '',
    shop: SHOPS[0],
    obs: '',
    waitingParts: false
  });
  
  const [showPriorityModal, setShowPriorityModal] = useState(false);
  const [priorityComment, setPriorityComment] = useState('');
  
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const canManageLayout = user.role === 'Admin' || user.permissions.includes('MANAGE_LAYOUT');
  const canSetPriority = user.role === 'Admin' || user.permissions.includes('SET_PRIORITY');
  const canAddLane = user.role === 'Admin' || user.permissions.includes('ADD_LANE');
  const canDeleteLane = user.role === 'Admin' || user.permissions.includes('DELETE_LANE');

  useEffect(() => {
    loadSpots();
  }, [mode]);

  const loadSpots = async () => {
    setLoading(true);
    const data = await db.getSpots(mode);
    setSpots(data);
    setLoading(false);
  };

  const handleSearch = () => {
    if (!searchVin) return;
    const found = spots.find(s => s.vin && (s.vin === searchVin || s.vin.endsWith(searchVin)));
    if (found) {
      setHighlightedSpotId(found.id);
      setTimeout(() => setHighlightedSpotId(null), 5000);
      const el = document.getElementById(`spot-${found.id}`);
      if(el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      alert('Vehicle not found (未找到车辆)');
    }
  };

  const handleSpotClick = (spot: ParkingSpot) => {
    if (user.role === 'Visitor') return;
    setSelectedSpot(spot);
    setAllocationForm(prev => ({ ...prev, vin: '', obs: '', waitingParts: false }));
  };

  const openPriorityModal = async () => {
      if(selectedSpot?.priority) {
         await db.updateSpot(selectedSpot.id, { priority: false, priorityComment: undefined });
         setSelectedSpot(null);
         loadSpots();
      } else {
         setPriorityComment('');
         setShowPriorityModal(true);
      }
  };

  const confirmPriority = async () => {
      if(!selectedSpot) return;
      await db.updateSpot(selectedSpot.id, { priority: true, priorityComment: priorityComment });
      setShowPriorityModal(false);
      setSelectedSpot(null);
      loadSpots();
  };

  const handleAllocate = async () => {
    if (!selectedSpot) return;
    
    const allSpotsBox = await db.getSpots('BOX_REPAIR');
    const allSpotsPark = await db.getSpots('PARKING');
    const allSpots = [...allSpotsBox, ...allSpotsPark];
    
    if (allSpots.some(s => s.vin === allocationForm.vin)) {
      alert('Error: VIN already exists in system! (错误：VIN 已存在)');
      return;
    }

    if (allocationForm.vin.length !== 17) {
      alert('VIN must be 17 characters (VIN 必须是 17 个字符)');
      return;
    }

    await db.updateSpot(selectedSpot.id, {
      vin: allocationForm.vin,
      allocatedBy: user.fullName,
      allocatedAt: new Date().toISOString(),
      shop: allocationForm.shop,
      waitingParts: allocationForm.waitingParts
    });

    await db.logHistory(allocationForm.vin, 'ALLOCATION', user.fullName, `Allocated to ${selectedSpot.id} in ${mode}`, mode === 'BOX_REPAIR' ? 'BOX_REPAIR' : 'PARKING');

    if (allocationForm.waitingParts) {
       alert("Please proceed to Supply Parts to request items.");
    }

    setSelectedSpot(null);
    loadSpots();
  };

  const handleDeallocate = async () => {
    if (!selectedSpot || !selectedSpot.vin) return;
    
    await db.updateSpot(selectedSpot.id, {
      vin: null,
      allocatedBy: null,
      allocatedAt: null,
      shop: null,
      waitingParts: false,
      priority: false,
      priorityComment: undefined
    });

    await db.logHistory(selectedSpot.vin, 'DEALLOCATION', user.fullName, `Removed from ${selectedSpot.id}`, mode === 'BOX_REPAIR' ? 'BOX_REPAIR' : 'PARKING');
    setSelectedSpot(null);
    loadSpots();
  };

  const handleRenameLane = async (lane: string) => {
      if(!canManageLayout) return;
      const newName = prompt(`Rename Lane ${lane} to:`, lane);
      if(newName && newName !== lane) {
          await db.renameLane(mode, lane, newName);
          loadSpots();
      }
  };

  const handleAddSpot = async (lane: string) => {
      if(!canManageLayout) return;
      await db.addSpotToLane(mode, lane);
      loadSpots();
  };

  const handleRemoveSpot = async (lane: string) => {
      if(!canManageLayout) return;
      await db.removeSpotFromLane(mode, lane);
      loadSpots();
  };

  const handleAddNewLane = async () => {
      if(!canAddLane) return alert("Permission Denied");
      const nameInput = prompt("Enter new Lane Letter/Name (e.g. G):");
      if(!nameInput) return;
      
      const name = nameInput.trim().toUpperCase();
      const countStr = prompt(`How many spots for Lane ${name}?`, "1");
      const count = parseInt(countStr || "1");
      
      if(count > 0) {
          const success = await db.addNewLane(mode, name, count);
          if(success) {
              loadSpots();
              setTimeout(() => {
                 window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
              }, 100);
          } else {
              alert("Lane already exists or invalid data.");
          }
      }
  };

  const handleDeleteLane = async (lane: string) => {
      if(!canDeleteLane) return alert("Permission Denied");
      const confirmDelete = window.confirm(`Are you sure you want to delete Lane ${lane}? This action cannot be undone.`);
      if(confirmDelete) {
          const success = await db.deleteLane(mode, lane);
          if(success) {
              loadSpots();
          } else {
              alert("Cannot delete Lane: There are vehicles allocated to spots in this lane. Please deallocate them first.");
          }
      }
  };

  const exportToXLSX = () => {
    let data = spots.map(s => ({
        ID: s.id,
        Lane: s.lane,
        Number: s.number,
        VIN: s.vin || '',
        User: s.allocatedBy || '',
        Time: s.allocatedAt || '',
        Shop: s.shop || '',
        WaitingParts: s.waitingParts ? 'Yes' : 'No'
    }));

    if (startDate) data = data.filter(d => d.Time >= startDate);
    if (endDate) data = data.filter(d => d.Time <= endDate);
    
    db.exportData(data, `${mode}_Data`);
  };

  const lanes = useMemo<Record<string, ParkingSpot[]>>(() => {
    const grouped: Record<string, ParkingSpot[]> = {};
    spots.forEach(spot => {
      if (!grouped[spot.lane]) grouped[spot.lane] = [];
      grouped[spot.lane].push(spot);
    });
    return grouped;
  }, [spots]);

  const sortedLaneKeys = Object.keys(lanes).sort((a,b) => a.localeCompare(b));

  return (
    <div className="flex flex-col min-h-screen pb-10">
      <div className="flex justify-between items-center mb-6">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="p-2 bg-slate-800 rounded-full hover:bg-slate-700">
            <ArrowLeft />
          </button>
          <h2 className="text-2xl font-bold">
            {mode === 'BOX_REPAIR' ? 'GWM Box Repair (GWM 盒子维修)' : 'GWM Parking (GWM 停车处)'}
          </h2>
        </div>
        
        <div className="flex gap-4 items-center">
           <div className="flex bg-slate-800 rounded-lg overflow-hidden border border-slate-700">
             <input 
               type="text" 
               placeholder="Search VIN (6 digits)..." 
               className="bg-transparent px-4 py-2 outline-none w-48 text-sm"
               value={searchVin}
               onChange={(e) => setSearchVin(e.target.value)}
             />
             <button onClick={handleSearch} className="px-4 bg-blue-600 hover:bg-blue-700">
               <Search size={18} />
             </button>
           </div>
           
           <div className="flex items-center gap-2 bg-slate-800 p-1 rounded-lg border border-slate-700">
             <input 
                type="date" 
                className="bg-transparent text-sm text-slate-300 outline-none px-2"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
             />
             <span className="text-slate-400">-</span>
             <input 
                type="date" 
                className="bg-transparent text-sm text-slate-300 outline-none px-2"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
             />
             <button onClick={exportToXLSX} className="bg-green-600 px-3 py-1.5 rounded hover:bg-green-700 text-sm font-bold flex gap-1">
               <Download size={16} /> XLSX
             </button>
           </div>
        </div>
      </div>

      <div className="bg-[#1e293b] rounded-xl border border-slate-700 p-8 shadow-inner relative mb-8">
        {loading ? <div className="text-center p-10">Loading map...</div> : (
          <div className="flex flex-col gap-8 min-w-max">
            {sortedLaneKeys.map((laneName) => {
              const laneSpots = lanes[laneName];
              return (
              <div key={laneName} className="flex flex-col">
                 <div className="flex items-center mb-2 gap-4">
                    <div className="bg-yellow-500 text-black font-bold px-4 py-1 rounded-r-md shadow-lg transform -translate-x-4 flex items-center gap-2">
                       LANE {laneName}
                       {canManageLayout && (
                          <button onClick={() => handleRenameLane(laneName)} className="p-1 hover:bg-black/20 rounded">
                              <Edit3 size={12} />
                          </button>
                       )}
                       {canDeleteLane && (
                          <button onClick={() => handleDeleteLane(laneName)} className="p-1 hover:bg-red-600 hover:text-white rounded text-red-900" title="Delete Lane">
                              <Trash2 size={12} />
                          </button>
                       )}
                    </div>
                    {canManageLayout && (
                        <div className="flex items-center bg-slate-800 rounded border border-slate-600">
                           <button onClick={() => handleRemoveSpot(laneName)} className="p-1 hover:text-red-400 border-r border-slate-600"><Minus size={14} /></button>
                           <button onClick={() => handleAddSpot(laneName)} className="p-1 hover:text-green-400"><Plus size={14} /></button>
                        </div>
                    )}
                    <div className="h-0.5 bg-slate-500 flex-1 border-b border-dashed border-slate-400 opacity-30"></div>
                 </div>
                 
                 <div className="flex gap-4 px-4 flex-wrap">
                    {laneSpots.map(spot => (
                      <div
                        key={spot.id}
                        id={`spot-${spot.id}`}
                        onClick={() => handleSpotClick(spot)}
                        className={`
                          relative w-32 h-48 border-x-2 border-slate-500/50 flex flex-col justify-between p-2 cursor-pointer transition-all
                          hover:bg-slate-700/50
                          ${highlightedSpotId === spot.id ? 'animate-blink-red' : ''}
                          ${spot.priority ? 'animate-blink-red border-yellow-400 ring-4 ring-red-500' : ''}
                          ${spot.vin ? 'bg-red-600' : ''} 
                        `}
                      >
                         <div className="flex justify-between items-center text-xs font-bold text-slate-300 border-b border-white/20 pb-1">
                            <span>{spot.number}</span>
                            {spot.priority && <Flag size={12} className="text-yellow-300 fill-yellow-300"/>}
                         </div>
                         
                         {spot.vin ? (
                           <div className="flex-1 flex flex-col items-center justify-center gap-1">
                              <CarIcon className={`w-10 h-10 ${spot.priority ? 'text-yellow-300' : 'text-white'}`} />
                              <div className="bg-black/40 w-full p-1 rounded text-center">
                                  <div className="text-[10px] font-mono font-bold text-white">{spot.vin.slice(-6)}</div>
                                  <div className="text-[9px] text-yellow-200 truncate">{spot.shop}</div>
                              </div>
                              <div className="text-[8px] text-white/80 text-center leading-tight">
                                 {spot.allocatedAt ? new Date(spot.allocatedAt).toLocaleDateString() : ''} <br/>
                                 {spot.allocatedAt ? new Date(spot.allocatedAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : ''}
                              </div>
                           </div>
                         ) : (
                           <div className="flex-1 flex items-center justify-center">
                              <span className="text-slate-700 text-3xl font-bold opacity-20">P</span>
                           </div>
                         )}
                         <div className="text-[10px] text-center text-slate-400 mt-1">{spot.lane}-{spot.number}</div>
                      </div>
                    ))}
                 </div>
                 <div className="h-0.5 bg-slate-500 border-b border-dashed border-slate-400 opacity-30 mt-2"></div>
              </div>
            );
            })}
          </div>
        )}
      </div>

      {canAddLane && (
        <div className="flex justify-center pb-8">
            <button onClick={handleAddNewLane} className="bg-slate-800 hover:bg-slate-700 border border-slate-600 px-6 py-3 rounded-xl font-bold flex items-center gap-2 shadow-lg transition">
                <MapPin size={20} className="text-blue-400" />
                Add New Lane (添加新车道)
            </button>
        </div>
      )}

      {selectedSpot && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 backdrop-blur-sm">
          <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 w-96 shadow-2xl">
            <h3 className="text-xl font-bold mb-4 border-b border-slate-700 pb-2">
              Spot {selectedSpot.id} Action
            </h3>
            
            {selectedSpot.vin ? (
              <div className="space-y-4">
                <div className="bg-slate-900 p-4 rounded text-sm text-slate-300">
                  <p><strong className="text-slate-400">VIN:</strong> {selectedSpot.vin}</p>
                  <p><strong className="text-slate-400">Shop:</strong> {selectedSpot.shop}</p>
                  <p><strong className="text-slate-400">User:</strong> {selectedSpot.allocatedBy}</p>
                  <p><strong className="text-slate-400">Date:</strong> {new Date(selectedSpot.allocatedAt!).toLocaleString()}</p>
                </div>
                {canSetPriority && (
                    <button 
                        onClick={openPriorityModal}
                        className={`w-full py-2 rounded font-bold border ${selectedSpot.priority ? 'bg-transparent border-red-500 text-red-500 hover:bg-red-900/20' : 'bg-red-600/20 border-red-600 text-red-400 hover:bg-red-600/40'}`}
                    >
                        {selectedSpot.priority ? 'Remove Priority' : 'Set Priority (Red Blink)'}
                    </button>
                )}
                <button 
                  onClick={handleDeallocate}
                  className="w-full bg-red-600 hover:bg-red-700 text-white py-2 rounded font-bold"
                >
                  Deallocate (车辆下线)
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">VIN Number (17 Digits)</label>
                  <input 
                    className="w-full bg-slate-900 border border-slate-600 rounded p-2 focus:border-blue-500 outline-none"
                    value={allocationForm.vin}
                    onChange={e => setAllocationForm({...allocationForm, vin: e.target.value.toUpperCase()})}
                    maxLength={17}
                    placeholder="Enter VIN..."
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Responsible Shop</label>
                  <select 
                    className="w-full bg-slate-900 border border-slate-600 rounded p-2 outline-none"
                    value={allocationForm.shop}
                    onChange={e => setAllocationForm({...allocationForm, shop: e.target.value})}
                  >
                    {SHOPS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                   <input 
                    type="checkbox" 
                    id="waiting"
                    checked={allocationForm.waitingParts}
                    onChange={e => setAllocationForm({...allocationForm, waitingParts: e.target.checked})}
                    className="w-4 h-4 accent-blue-600"
                   />
                   <label htmlFor="waiting" className="text-sm">Waiting for parts? (等待零件?)</label>
                </div>
                <button 
                  onClick={handleAllocate}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 rounded font-bold"
                >
                  Allocate (分配)
                </button>
              </div>
            )}
            <button 
              onClick={() => setSelectedSpot(null)}
              className="mt-4 w-full bg-transparent text-slate-400 hover:text-white py-1 text-sm"
            >
              Cancel (取消)
            </button>
          </div>
        </div>
      )}

      {showPriorityModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[60]">
            <div className="bg-slate-800 p-6 rounded-lg w-96 border border-red-500">
               <h3 className="text-xl font-bold text-red-500 mb-4">Set Priority Reason</h3>
               <textarea 
                  className="w-full bg-slate-900 border border-slate-600 rounded p-2 text-white h-24 mb-4"
                  placeholder="Enter reason for priority..."
                  value={priorityComment}
                  onChange={e => setPriorityComment(e.target.value)}
               />
               <div className="flex gap-2">
                   <button onClick={() => setShowPriorityModal(false)} className="flex-1 py-2 bg-slate-700 rounded">Cancel</button>
                   <button onClick={confirmPriority} className="flex-1 py-2 bg-red-600 hover:bg-red-700 rounded font-bold">Set Priority</button>
               </div>
            </div>
        </div>
      )}
    </div>
  );
}

function CarIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>
    </svg>
  );
}