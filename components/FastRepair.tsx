import React, { useState, useEffect } from 'react';
import { User, Vehicle, CAR_MODELS, COLORS } from '../types';
import { db } from '../services/mockSupabase';
import { ArrowLeft, Plus, Download, CheckCircle, Edit } from 'lucide-react';

interface FastRepairProps {
  user: User;
  onBack: () => void;
}

export default function FastRepair({ user, onBack }: FastRepairProps) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [search, setSearch] = useState('');
  const [exportDate, setExportDate] = useState('');
  
  const [formMode, setFormMode] = useState<'ADD' | 'EDIT'>('ADD');
  const [newCar, setNewCar] = useState<Partial<Vehicle>>({
    vin: '',
    model: CAR_MODELS[0],
    color: COLORS[0],
    origin: 'FINAL LINE',
    destination: 'FAST REPAIR',
    observations: ''
  });
  const [customOrigin, setCustomOrigin] = useState('');
  const [originSelect, setOriginSelect] = useState('FINAL LINE');

  useEffect(() => {
    refresh();
  }, []);

  const refresh = async () => {
    const data = await db.getVehicles();
    setVehicles(data);
  };

  const openAddModal = () => {
     setFormMode('ADD');
     setNewCar({
        vin: '', model: CAR_MODELS[0], color: COLORS[0], 
        origin: 'FINAL LINE', destination: 'FAST REPAIR', observations: ''
     });
     setOriginSelect('FINAL LINE');
     setCustomOrigin('');
     setShowAddModal(true);
  };

  const openEditModal = (v: Vehicle) => {
      setFormMode('EDIT');
      setNewCar({...v});
      const originParts = v.origin.split(' - ');
      if(['FINAL LINE', 'PARKING', 'OFFLINE'].includes(originParts[0])) {
          setOriginSelect(originParts[0]);
          setCustomOrigin('');
      } else {
          setOriginSelect('OTHERS');
          setCustomOrigin(originParts[1] || v.origin);
      }
      setShowAddModal(true);
  };

  const handleSave = async () => {
    if (!newCar.vin || newCar.vin.length !== 17) {
      alert('Invalid VIN');
      return;
    }

    const finalOrigin = originSelect === 'OTHERS' ? `OTHERS - ${customOrigin}` : originSelect;

    if(formMode === 'ADD') {
        await db.addVehicle({
          ...newCar as Vehicle,
          origin: finalOrigin,
          status: newCar.destination === 'OFFLINE' ? 'OFFLINE' : (newCar.destination === 'AOFF' ? 'AOFF' : 'FAST REPAIR'),
          history: [],
          createdAt: new Date().toISOString(),
          createdBy: user.fullName
        });
    } else {
        await db.updateVehicle(newCar.vin!, {
            ...newCar,
            origin: finalOrigin,
            status: newCar.destination === 'OFFLINE' ? 'OFFLINE' : (newCar.destination === 'AOFF' ? 'AOFF' : 'FAST REPAIR'),
        });
    }

    setShowAddModal(false);
    refresh();
  };

  const moveToAOFF = async (vin: string) => {
    await db.updateVehicle(vin, { status: 'AOFF', destination: 'AOFF' });
    await db.logHistory(vin, 'MOVE_AOFF', user.fullName, 'Moved to AOFF', 'FAST_REPAIR');
    refresh();
  };

  const handleExport = () => {
    let data = vehicles;
    if(exportDate) {
        data = data.filter(v => v.createdAt && v.createdAt.startsWith(exportDate));
    }
    db.exportData(data, 'FastRepair_Vehicles');
  };

  const canEdit = (v: Vehicle) => {
      if(!v.createdAt) return true;
      const diff = new Date().getTime() - new Date(v.createdAt).getTime();
      return diff < 30 * 60 * 1000;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'AOFF': return 'bg-green-500/20 text-green-400 border-green-500/50';
      case 'OFFLINE': return 'bg-red-500/20 text-red-400 border-red-500/50';
      case 'FAST REPAIR': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50';
      default: return 'bg-slate-700';
    }
  };

  const filtered = vehicles.filter(v => v.vin.includes(search));

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="p-2 bg-slate-800 rounded-full hover:bg-slate-700">
            <ArrowLeft />
          </button>
          <h2 className="text-2xl font-bold">Fast Repair (快速维修)</h2>
        </div>
        <div className="flex gap-4">
            <div className="flex items-center gap-2 bg-slate-800 p-1 rounded-lg border border-slate-700">
             <input 
                type="date" 
                className="bg-transparent text-sm text-slate-300 outline-none px-2"
                value={exportDate}
                onChange={e => setExportDate(e.target.value)}
             />
             <button onClick={handleExport} className="bg-green-600 px-3 py-1.5 rounded hover:bg-green-700 text-sm font-bold flex gap-1">
               <Download size={16} /> XLSX
             </button>
           </div>
           <button onClick={openAddModal} className="bg-blue-600 px-4 py-2 rounded flex items-center gap-2 hover:bg-blue-700">
             <Plus size={18} /> Add Car (添加车辆)
           </button>
        </div>
      </div>

      <div className="bg-slate-900 rounded-xl border border-slate-800 p-6">
        <input 
          className="w-full bg-slate-800 p-3 rounded mb-4 text-white border border-slate-700" 
          placeholder="Search VIN..." 
          value={search}
          onChange={e => setSearch(e.target.value)}
        />

        <div className="space-y-3">
          {filtered.map((car, idx) => (
            <div key={idx} className={`p-4 rounded-lg border flex items-center justify-between ${getStatusColor(car.status)}`}>
              <div>
                 <div className="font-mono text-lg font-bold">{car.vin}</div>
                 <div className="text-sm opacity-80">{car.model} | {car.color} | From: {car.origin}</div>
                 <div className="text-xs opacity-60 mt-1">{car.observations}</div>
                 <div className="text-xs text-white/70 mt-2 flex gap-4">
                     {car.createdBy && <span>Resp: {car.createdBy}</span>}
                     {car.createdAt && <span>Added: {new Date(car.createdAt).toLocaleString()}</span>}
                 </div>
              </div>
              <div className="flex items-center gap-4">
                <span className="font-bold">{car.status}</span>
                {canEdit(car) && (
                    <button onClick={() => openEditModal(car)} className="p-2 bg-slate-700 hover:bg-slate-600 rounded-full" title="Edit (Avail 30m)">
                        <Edit size={16} />
                    </button>
                )}
                {car.status !== 'AOFF' && (
                  <button 
                    onClick={() => moveToAOFF(car.vin)}
                    className="p-2 bg-green-600 hover:bg-green-700 text-white rounded-full" 
                    title="Move to AOFF"
                  >
                    <CheckCircle size={18} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
           <div className="bg-slate-800 p-6 rounded-lg w-full max-w-lg border border-slate-700">
              <h3 className="text-xl font-bold mb-4">{formMode === 'ADD' ? 'Add Vehicle' : 'Edit Vehicle'}</h3>
              <div className="grid grid-cols-2 gap-4">
                 <div>
                    <label className="text-xs text-slate-400">VIN Number</label>
                    <input className="w-full bg-slate-900 p-2 rounded border border-slate-600" placeholder="VIN (17 chars)" maxLength={17} value={newCar.vin} onChange={e => setNewCar({...newCar, vin: e.target.value.toUpperCase()})} disabled={formMode === 'EDIT'} />
                 </div>
                 <div>
                    <label className="text-xs text-slate-400">Car Model</label>
                    <select className="w-full bg-slate-900 p-2 rounded border border-slate-600" value={newCar.model} onChange={e => setNewCar({...newCar, model: e.target.value})}>{CAR_MODELS.map(m => <option key={m}>{m}</option>)}</select>
                 </div>
                 <div>
                    <label className="text-xs text-slate-400">Color</label>
                    <select className="w-full bg-slate-900 p-2 rounded border border-slate-600" value={newCar.color} onChange={e => setNewCar({...newCar, color: e.target.value})}>{COLORS.map(c => <option key={c}>{c}</option>)}</select>
                 </div>
                 
                 <div className="col-span-1 grid grid-cols-2 gap-2">
                    <div>
                        <label className="text-xs text-slate-400">Origin</label>
                        <select className="w-full bg-slate-900 p-2 rounded border border-slate-600" value={originSelect} onChange={e => setOriginSelect(e.target.value)}>
                            <option>FINAL LINE</option>
                            <option>PARKING</option>
                            <option>OFFLINE</option>
                            <option>OTHERS</option>
                        </select>
                    </div>
                    {originSelect === 'OTHERS' && (
                        <div>
                            <label className="text-xs text-slate-400">Specify Origin</label>
                            <input className="w-full bg-slate-900 p-2 rounded border border-slate-600" placeholder="..." value={customOrigin} onChange={e => setCustomOrigin(e.target.value)} />
                        </div>
                    )}
                 </div>

                 <div>
                    <label className="text-xs text-slate-400">Destiny</label>
                    <select className="w-full bg-slate-900 p-2 rounded border border-slate-600" value={newCar.destination} onChange={e => setNewCar({...newCar, destination: e.target.value})}>
                        <option>FAST REPAIR</option>
                        <option>OFFLINE</option>
                        <option>AOFF</option>
                    </select>
                 </div>
                 
                 <div className="col-span-2">
                    <label className="text-xs text-slate-400">Observations</label>
                    <textarea className="w-full bg-slate-900 p-2 rounded border border-slate-600 h-24" placeholder="Enter observations..." value={newCar.observations} onChange={e => setNewCar({...newCar, observations: e.target.value})}></textarea>
                 </div>
              </div>
              <div className="flex gap-2 mt-4">
                <button onClick={() => setShowAddModal(false)} className="flex-1 py-2 bg-slate-700 rounded">Cancel</button>
                <button onClick={handleSave} className="flex-1 py-2 bg-blue-600 rounded font-bold">Save</button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
}