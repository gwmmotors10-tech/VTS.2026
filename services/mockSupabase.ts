import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { User, ParkingSpot, RequestPart, Vehicle, HistoryLog, ReworkSession, Role, HistoryCategory, ChatMessage, ProductionBatch } from '../types';
import * as XLSX from 'xlsx';

/* 
  !!! IMPORTANT !!!
  To setup the specific parking layout requested, run this SQL in your Supabase SQL Editor:

  -- 1. Create Tables (If they don't exist)
  CREATE TABLE IF NOT EXISTS public.users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL,
      photo_url TEXT,
      password TEXT NOT NULL,
      permissions TEXT[] DEFAULT '{}',
      reworker_status TEXT DEFAULT 'OFFLINE',
      created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
  );

  CREATE TABLE IF NOT EXISTS public.parking_spots (
      id TEXT PRIMARY KEY,
      lane TEXT NOT NULL,
      number INTEGER NOT NULL,
      area TEXT NOT NULL CHECK (area IN ('BOX_REPAIR', 'PARKING')),
      vin TEXT,
      allocated_at TIMESTAMP WITH TIME ZONE,
      allocated_by TEXT,
      shop TEXT,
      waiting_parts BOOLEAN DEFAULT FALSE,
      priority BOOLEAN DEFAULT FALSE,
      priority_comment TEXT,
      reallocation_reason TEXT
  );

  CREATE TABLE IF NOT EXISTS public.vehicles (
      vin TEXT PRIMARY KEY,
      model TEXT NOT NULL,
      color TEXT NOT NULL,
      origin TEXT NOT NULL,
      destination TEXT NOT NULL,
      status TEXT NOT NULL,
      missing_parts TEXT,
      observations TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
      created_by TEXT
  );

  CREATE TABLE IF NOT EXISTS public.part_requests (
      id TEXT PRIMARY KEY,
      vin TEXT,
      line TEXT,
      part_number TEXT NOT NULL,
      part_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      reason TEXT,
      requester TEXT NOT NULL,
      requested_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
      approved_at TIMESTAMP WITH TIME ZONE,
      processed_by TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING',
      type TEXT NOT NULL,
      color TEXT
  );

  CREATE TABLE IF NOT EXISTS public.rework_sessions (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      vin TEXT NOT NULL,
      user_name TEXT NOT NULL,
      start_time TIMESTAMP WITH TIME ZONE NOT NULL,
      end_time TIMESTAMP WITH TIME ZONE,
      status TEXT,
      defects_count INTEGER DEFAULT 0,
      shop TEXT,
      observations TEXT,
      not_finished_reason TEXT
  );

  CREATE TABLE IF NOT EXISTS public.rework_materials (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      session_id UUID REFERENCES public.rework_sessions(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      qty INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS public.production_batches (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      line TEXT NOT NULL,
      total_qty INTEGER NOT NULL,
      models TEXT[] NOT NULL,
      colors JSONB NOT NULL,
      status TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
      completed_at TIMESTAMP WITH TIME ZONE
  );

  CREATE TABLE IF NOT EXISTS public.chat_messages (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      user_id TEXT,
      user_name TEXT NOT NULL,
      user_photo TEXT,
      recipient_id TEXT,
      text TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
  );

  CREATE TABLE IF NOT EXISTS public.history_logs (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      date TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
      vin TEXT,
      action TEXT NOT NULL,
      user_name TEXT NOT NULL,
      details TEXT,
      category TEXT NOT NULL
  );

  -- 2. Initial Admin User
  INSERT INTO public.users (id, username, full_name, role, password, permissions, reworker_status)
  VALUES ('admin-init', 'Admin', 'Admin Geral', 'Admin', 'logistica@321', ARRAY['ALL'], 'OFFLINE')
  ON CONFLICT (username) DO NOTHING;

  -- 3. Initialize Parking Spots Layout
  -- WARNING: This deletes existing spots to reset the layout!
  DELETE FROM public.parking_spots;

  -- BOX REPAIR SPOTS
  -- Lane A (10 spots)
  INSERT INTO public.parking_spots (id, lane, number, area)
  SELECT 'BOX_REPAIR-A-' || i, 'A', i, 'BOX_REPAIR' FROM generate_series(1, 10) i;

  -- Lane B (10 spots)
  INSERT INTO public.parking_spots (id, lane, number, area)
  SELECT 'BOX_REPAIR-B-' || i, 'B', i, 'BOX_REPAIR' FROM generate_series(1, 10) i;

  -- Lane C (8 spots)
  INSERT INTO public.parking_spots (id, lane, number, area)
  SELECT 'BOX_REPAIR-C-' || i, 'C', i, 'BOX_REPAIR' FROM generate_series(1, 8) i;

  -- Lane D (6 spots)
  INSERT INTO public.parking_spots (id, lane, number, area)
  SELECT 'BOX_REPAIR-D-' || i, 'D', i, 'BOX_REPAIR' FROM generate_series(1, 6) i;

  -- Lane SPOT REPAIR (7 spots)
  INSERT INTO public.parking_spots (id, lane, number, area)
  SELECT 'BOX_REPAIR-SPOT_REPAIR-' || i, 'SPOT_REPAIR', i, 'BOX_REPAIR' FROM generate_series(1, 7) i;

  -- PARKING SPOTS (Lanes A-F, 34 spots each)
  INSERT INTO public.parking_spots (id, lane, number, area)
  SELECT 'PARKING-A-' || i, 'A', i, 'PARKING' FROM generate_series(1, 34) i;
  
  INSERT INTO public.parking_spots (id, lane, number, area)
  SELECT 'PARKING-B-' || i, 'B', i, 'PARKING' FROM generate_series(1, 34) i;
  
  INSERT INTO public.parking_spots (id, lane, number, area)
  SELECT 'PARKING-C-' || i, 'C', i, 'PARKING' FROM generate_series(1, 34) i;
  
  INSERT INTO public.parking_spots (id, lane, number, area)
  SELECT 'PARKING-D-' || i, 'D', i, 'PARKING' FROM generate_series(1, 34) i;
  
  INSERT INTO public.parking_spots (id, lane, number, area)
  SELECT 'PARKING-E-' || i, 'E', i, 'PARKING' FROM generate_series(1, 34) i;
  
  INSERT INTO public.parking_spots (id, lane, number, area)
  SELECT 'PARKING-F-' || i, 'F', i, 'PARKING' FROM generate_series(1, 34) i;
*/

// Configuration
const SUPABASE_URL = 'https://uqahfzuoujqtgglsctei.supabase.co';
const SUPABASE_KEY = 'sb_publishable_NS2oWxTl5HFBkw0N4iBzLg_GRsHOb4A';

class SupabaseService {
  private supabase: SupabaseClient;
  private lines: string[] = ['Trim Line', 'Chassis Line', 'Final Line', 'Door Line', 'Engine Line'];

  constructor() {
    this.supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
  }

  // --- Mappers ---
  private mapUser(row: any): User {
    return {
      id: row.id,
      username: row.username,
      fullName: row.full_name,
      role: row.role as Role,
      photoUrl: row.photo_url,
      password: row.password, 
      permissions: row.permissions || [],
      reworkerStatus: row.reworker_status
    };
  }

  private mapSpot(row: any): ParkingSpot {
    return {
      id: row.id,
      lane: row.lane,
      number: row.number,
      area: row.area,
      vin: row.vin,
      allocatedAt: row.allocated_at,
      allocatedBy: row.allocated_by,
      shop: row.shop,
      waitingParts: row.waiting_parts,
      priority: row.priority,
      priorityComment: row.priority_comment,
      reallocationReason: row.reallocation_reason
    };
  }

  private mapVehicle(row: any): Vehicle {
    return {
      vin: row.vin,
      model: row.model,
      color: row.color,
      origin: row.origin,
      destination: row.destination,
      status: row.status,
      missingParts: row.missing_parts,
      observations: row.observations,
      createdAt: row.created_at,
      createdBy: row.created_by,
      history: []
    };
  }

  private mapRequest(row: any): RequestPart {
    return {
      id: row.id,
      vin: row.vin,
      line: row.line,
      partNumber: row.part_number,
      partName: row.part_name,
      quantity: row.quantity,
      reason: row.reason,
      requester: row.requester,
      requestedAt: row.requested_at,
      approvedAt: row.approved_at,
      processedBy: row.processed_by,
      status: row.status,
      type: row.type,
      color: row.color
    };
  }

  private mapRework(row: any, materials: any[] = []): ReworkSession {
    return {
      id: row.id,
      vin: row.vin,
      user: row.user_name,
      startTime: row.start_time,
      endTime: row.end_time,
      status: row.status,
      defectsCount: row.defects_count,
      shop: row.shop,
      observations: row.observations,
      notFinishedReason: row.not_finished_reason,
      materials: materials.map(m => ({ name: m.name, qty: m.qty }))
    };
  }

  private mapBatch(row: any): ProductionBatch {
    return {
      id: row.id,
      name: row.name,
      line: row.line,
      totalQty: row.total_qty,
      models: row.models || [],
      colors: row.colors || {},
      status: row.status,
      createdAt: row.created_at,
      completedAt: row.completed_at
    };
  }

  // --- Auth ---
  async login(username: string, password: string): Promise<{ user: User | null, error: string | null }> {
    try {
      const { data, error } = await this.supabase
        .from('users')
        .select('*')
        .eq('username', username)
        .eq('password', password)
        .maybeSingle();
      
      if (error) {
        console.error("Supabase Login Error:", error);
        // Ensure error is a string
        const errMsg = error.message || JSON.stringify(error);
        return { user: null, error: errMsg };
      }
      if (!data) return { user: null, error: 'Invalid credentials or user not found' };
      
      return { user: this.mapUser(data), error: null };
    } catch (e: any) {
      console.error("Login Exception:", e);
      const errMsg = e instanceof Error ? e.message : (typeof e === 'object' ? JSON.stringify(e) : String(e));
      return { user: null, error: errMsg };
    }
  }

  async register(user: Omit<User, 'id'>): Promise<{ success: boolean, error?: string }> {
    try {
      // Generate a text ID since we are using TEXT PRIMARY KEY in SQL
      const newId = `user-${Date.now()}-${Math.floor(Math.random()*1000)}`;
      
      const { error } = await this.supabase.from('users').insert({
        id: newId,
        username: user.username,
        full_name: user.fullName,
        role: user.role,
        password: user.password,
        permissions: user.permissions,
        reworker_status: 'OFFLINE'
      });
      
      if (error) {
        console.error("Register Error:", error);
        const errMsg = error.message || JSON.stringify(error);
        return { success: false, error: errMsg };
      }

      await this.logHistory(user.username, 'REGISTER', 'System', 'New user registered', 'USER_MANAGEMENT');
      return { success: true };
    } catch (e: any) {
      console.error("Register Exception:", e);
      const errMsg = e instanceof Error ? e.message : (typeof e === 'object' ? JSON.stringify(e) : String(e));
      return { success: false, error: errMsg };
    }
  }

  async getUsers(): Promise<User[]> {
    const { data, error } = await this.supabase.from('users').select('*').order('full_name');
    if (error) {
        console.error("Get Users Error:", error);
        return [];
    }
    return (data || []).map(this.mapUser);
  }

  async updateUser(user: User): Promise<void> {
    await this.supabase.from('users').update({
      full_name: user.fullName,
      role: user.role,
      photo_url: user.photoUrl,
      permissions: user.permissions,
      reworker_status: user.reworkerStatus
    }).eq('id', user.id);
  }

  async updateUserStatus(username: string, status: string): Promise<void> {
    await this.supabase.from('users').update({ reworker_status: status }).eq('username', username);
  }

  async deleteUser(userId: string): Promise<void> {
    await this.supabase.from('users').delete().eq('id', userId);
  }

  async changePassword(userId: string, newPass: string): Promise<void> {
    await this.supabase.from('users').update({ password: newPass }).eq('id', userId);
  }

  // --- Spots ---
  async getSpots(area: 'BOX_REPAIR' | 'PARKING'): Promise<ParkingSpot[]> {
    const { data } = await this.supabase
      .from('parking_spots')
      .select('*')
      .eq('area', area)
      .order('lane')
      .order('number');
    return (data || []).map(this.mapSpot);
  }

  async updateSpot(spotId: string, updates: Partial<ParkingSpot>): Promise<void> {
    const dbUpdates: any = {};
    if (updates.vin !== undefined) dbUpdates.vin = updates.vin;
    if (updates.allocatedBy !== undefined) dbUpdates.allocated_by = updates.allocatedBy;
    if (updates.allocatedAt !== undefined) dbUpdates.allocated_at = updates.allocatedAt;
    if (updates.shop !== undefined) dbUpdates.shop = updates.shop;
    if (updates.waitingParts !== undefined) dbUpdates.waiting_parts = updates.waitingParts;
    if (updates.priority !== undefined) dbUpdates.priority = updates.priority;
    if (updates.priorityComment !== undefined) dbUpdates.priority_comment = updates.priorityComment;
    if (updates.reallocationReason !== undefined) dbUpdates.reallocation_reason = updates.reallocationReason;

    await this.supabase.from('parking_spots').update(dbUpdates).eq('id', spotId);
  }

  async renameLane(area: 'BOX_REPAIR' | 'PARKING', oldLane: string, newLane: string): Promise<void> {
    const spots = await this.getSpots(area);
    const laneSpots = spots.filter(s => s.lane === oldLane);
    
    for (const spot of laneSpots) {
      const newId = `${area}-${newLane}-${spot.number}`;
      await this.supabase.from('parking_spots').update({ lane: newLane, id: newId }).eq('id', spot.id);
    }
  }

  async addSpotToLane(area: 'BOX_REPAIR' | 'PARKING', lane: string): Promise<void> {
    const spots = await this.getSpots(area);
    const laneSpots = spots.filter(s => s.lane === lane);
    const nextNum = laneSpots.length + 1;
    const newId = `${area}-${lane}-${nextNum}`;
    
    await this.supabase.from('parking_spots').insert({
      id: newId,
      lane,
      number: nextNum,
      area
    });
  }

  async removeSpotFromLane(area: 'BOX_REPAIR' | 'PARKING', lane: string): Promise<void> {
    const spots = await this.getSpots(area);
    const laneSpots = spots.filter(s => s.lane === lane);
    if (laneSpots.length === 0) return;
    const last = laneSpots[laneSpots.length - 1];
    
    if (last.vin) {
      alert("Cannot remove occupied spot!");
      return;
    }
    await this.supabase.from('parking_spots').delete().eq('id', last.id);
  }

  async addNewLane(area: 'BOX_REPAIR' | 'PARKING', laneName: string, spotCount: number): Promise<boolean> {
     const cleanName = laneName.trim().toUpperCase();
     const { data } = await this.supabase.from('parking_spots').select('id').eq('area', area).eq('lane', cleanName).limit(1);
     if (data && data.length > 0) return false;

     const inserts = [];
     for(let i=1; i<=spotCount; i++) {
        inserts.push({
            id: `${area}-${cleanName}-${i}`,
            lane: cleanName,
            number: i,
            area
        });
     }
     const { error } = await this.supabase.from('parking_spots').insert(inserts);
     return !error;
  }

  async deleteLane(area: 'BOX_REPAIR' | 'PARKING', lane: string): Promise<boolean> {
     const { data } = await this.supabase.from('parking_spots').select('vin').eq('area', area).eq('lane', lane).not('vin', 'is', null);
     if (data && data.length > 0) return false;

     await this.supabase.from('parking_spots').delete().eq('area', area).eq('lane', lane);
     return true;
  }

  // --- Vehicles ---
  async getVehicles(): Promise<Vehicle[]> {
    const { data } = await this.supabase.from('vehicles').select('*').order('created_at', { ascending: false });
    return (data || []).map(this.mapVehicle);
  }

  async addVehicle(vehicle: Vehicle): Promise<void> {
    await this.supabase.from('vehicles').insert({
        vin: vehicle.vin,
        model: vehicle.model,
        color: vehicle.color,
        origin: vehicle.origin,
        destination: vehicle.destination,
        status: vehicle.status,
        missing_parts: vehicle.missingParts,
        observations: vehicle.observations,
        created_at: vehicle.createdAt,
        created_by: vehicle.createdBy
    });
    await this.logHistory(vehicle.vin, 'VEHICLE_ADDED', 'System', `Added to ${vehicle.destination}`, 'FAST_REPAIR');
  }

  async updateVehicle(vin: string, updates: Partial<Vehicle>): Promise<void> {
    const dbUpdates: any = {};
    if (updates.status) dbUpdates.status = updates.status;
    if (updates.destination) dbUpdates.destination = updates.destination;
    if (updates.origin) dbUpdates.origin = updates.origin;
    if (updates.observations) dbUpdates.observations = updates.observations;
    
    await this.supabase.from('vehicles').update(dbUpdates).eq('vin', vin);
  }

  // --- Requests ---
  async getRequests(): Promise<RequestPart[]> {
    const { data } = await this.supabase.from('part_requests').select('*').order('requested_at', { ascending: false });
    return (data || []).map(this.mapRequest);
  }

  async addRequest(req: RequestPart): Promise<void> {
    await this.supabase.from('part_requests').insert({
        id: req.id,
        vin: req.vin,
        line: req.line,
        part_number: req.partNumber,
        part_name: req.partName,
        quantity: req.quantity,
        reason: req.reason,
        requester: req.requester,
        requested_at: req.requestedAt,
        status: req.status,
        type: req.type,
        color: req.color
    });
    await this.logHistory(req.vin || 'N/A', 'PART_REQUEST', req.requester, `Requested ${req.partName}`, 'SUPPLY_PARTS');
  }

  async updateRequest(id: string, updates: Partial<RequestPart>): Promise<void> {
    const dbUpdates: any = {};
    if (updates.status) dbUpdates.status = updates.status;
    if (updates.processedBy) dbUpdates.processed_by = updates.processedBy;
    if (updates.status === 'APPROVED') dbUpdates.approved_at = new Date().toISOString();
    
    await this.supabase.from('part_requests').update(dbUpdates).eq('id', id);
  }

  getLines(): string[] { return this.lines; }
  addLine(line: string) { if(!this.lines.includes(line)) this.lines.push(line); }
  removeLine(line: string) { this.lines = this.lines.filter(l => l !== line); }

  // --- Reworks ---
  async getReworks(): Promise<ReworkSession[]> {
    const { data: sessions } = await this.supabase.from('rework_sessions').select('*').order('start_time', { ascending: false });
    if (!sessions) return [];
    
    const results: ReworkSession[] = [];
    for(const s of sessions) {
        const { data: mats } = await this.supabase.from('rework_materials').select('*').eq('session_id', s.id);
        results.push(this.mapRework(s, mats || []));
    }
    return results;
  }

  async addRework(session: ReworkSession): Promise<void> {
    const { data, error } = await this.supabase.from('rework_sessions').insert({
        vin: session.vin,
        user_name: session.user,
        start_time: session.startTime,
        end_time: session.endTime,
        status: session.status,
        defects_count: session.defectsCount,
        shop: session.shop,
        observations: session.observations,
        not_finished_reason: session.notFinishedReason
    }).select().single();

    if (error || !data) {
        console.error("Failed to add rework", error);
        return;
    }

    if (session.materials.length > 0) {
        const mats = session.materials.map(m => ({
            session_id: data.id,
            name: m.name,
            qty: m.qty
        }));
        await this.supabase.from('rework_materials').insert(mats);
    }
    await this.logHistory(session.vin, 'REWORK_SESSION', session.user, `Status: ${session.status}`, 'REWORKERS');
  }

  // --- Batches ---
  async getBatches(): Promise<ProductionBatch[]> {
    const { data } = await this.supabase.from('production_batches').select('*').order('created_at', { ascending: false });
    return (data || []).map(this.mapBatch);
  }

  async addBatch(batch: ProductionBatch): Promise<void> {
    if (batch.status === 'ACTIVE') {
         await this.supabase.from('production_batches')
           .update({ status: 'COMPLETED', completed_at: new Date().toISOString() })
           .eq('line', batch.line)
           .eq('status', 'ACTIVE');
    }

    await this.supabase.from('production_batches').insert({
        id: batch.id,
        name: batch.name,
        line: batch.line,
        total_qty: batch.totalQty,
        models: batch.models,
        colors: batch.colors,
        status: batch.status,
        created_at: batch.createdAt
    });
  }

  async updateBatch(id: string, updates: Partial<ProductionBatch>): Promise<void> {
    const dbUpdates: any = {};
    if (updates.name) dbUpdates.name = updates.name;
    if (updates.totalQty !== undefined) dbUpdates.total_qty = updates.totalQty;
    if (updates.models) dbUpdates.models = updates.models;
    if (updates.colors) dbUpdates.colors = updates.colors;
    if (updates.status) dbUpdates.status = updates.status;
    if (updates.completedAt) dbUpdates.completed_at = updates.completedAt;

    await this.supabase.from('production_batches').update(dbUpdates).eq('id', id);
  }

  async deleteBatch(id: string): Promise<void> {
    await this.supabase.from('production_batches').delete().eq('id', id);
  }

  async decrementBatchQty(batchId: string, color: string): Promise<void> {
      const { data: batch } = await this.supabase.from('production_batches').select('*').eq('id', batchId).single();
      if (!batch) return;

      const colors = batch.colors;
      if (colors[color] && colors[color] > 0) {
          colors[color]--;
          const newTotal = batch.total_qty - 1;
          const updates: any = { colors, total_qty: newTotal };
          
          if (newTotal === 0) {
              updates.status = 'COMPLETED';
              updates.completed_at = new Date().toISOString();
          }
          await this.supabase.from('production_batches').update(updates).eq('id', batchId);
      }
  }

  // --- History ---
  async getHistory(): Promise<HistoryLog[]> {
    const { data } = await this.supabase.from('history_logs').select('*').order('date', { ascending: false }).limit(500);
    return (data || []).map(r => ({
        id: r.id,
        date: r.date,
        vin: r.vin,
        action: r.action,
        user: r.user_name,
        details: r.details,
        category: r.category
    }));
  }

  async logHistory(vin: string, action: string, user: string, details: string, category: HistoryCategory): Promise<void> {
    await this.supabase.from('history_logs').insert({
        vin, action, user_name: user, details, category, date: new Date().toISOString()
    });
  }

  // --- Chat ---
  async getMessages(): Promise<ChatMessage[]> {
    const { data } = await this.supabase.from('chat_messages').select('*').order('created_at', { ascending: true }).limit(50);
    return (data || []).map(r => ({
        id: r.id,
        userId: r.user_id,
        userName: r.user_name,
        userPhoto: r.user_photo,
        recipientId: r.recipient_id,
        text: r.text,
        timestamp: r.created_at
    }));
  }

  async sendMessage(user: User, text: string, recipientId?: string): Promise<void> {
    await this.supabase.from('chat_messages').insert({
        user_id: user.id,
        user_name: user.fullName,
        user_photo: user.photoUrl,
        recipient_id: recipientId,
        text
    });
  }

  // --- Export ---
  exportData(data: any[], filename: string) {
    try {
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
      XLSX.writeFile(wb, `${filename}_${new Date().toISOString().split('T')[0]}.xlsx`);
    } catch (e) {
      console.error("Export failed", e);
      alert("Export failed. Please check console.");
    }
  }
}

export const db = new SupabaseService();