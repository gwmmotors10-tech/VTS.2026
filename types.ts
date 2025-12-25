export type Role = 
  | 'Reworker' 
  | 'Visitor' 
  | 'Team Leader' 
  | 'Group Leader' 
  | 'Analyst' 
  | 'Supervisor' 
  | 'Manager' 
  | 'Director' 
  | 'Admin';

export interface User {
  id: string;
  username: string; // 3 chars alphanumeric
  fullName: string;
  role: Role;
  photoUrl?: string;
  password?: string; // stored for mock auth
  permissions: string[];
  reworkerStatus?: 'ONLINE' | 'PAUSED' | 'OFFLINE'; // For Real-time tracking
}

export interface Vehicle {
  vin: string;
  model: string;
  color: string;
  origin: string;
  destination: string;
  status: 'AOFF' | 'OFFLINE' | 'FAST REPAIR';
  missingParts?: string;
  observations?: string;
  createdAt: string; // For 30min edit rule
  createdBy?: string; // Who added the car
  history: HistoryLog[];
}

export interface ParkingSpot {
  id: string; // e.g., "A-1"
  lane: string;
  number: number;
  area: 'BOX_REPAIR' | 'PARKING';
  vin: string | null;
  allocatedAt: string | null;
  allocatedBy: string | null;
  shop: string | null; // e.g., Body Shop
  waitingParts: boolean;
  priority: boolean;
  priorityComment?: string;
  reallocationReason?: string;
}

export interface RequestPart {
  id: string;
  vin: string | null;
  line?: string;
  partNumber: string;
  partName: string;
  quantity: number;
  reason: string;
  requester: string;
  requestedAt: string;
  approvedAt?: string;
  processedBy?: string; // User who approved/rejected
  status: 'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED' | 'UNAVAILABLE' | 'MISSING_PART';
  type: 'LINE' | 'REPAIR';
  color: string;
}

export type HistoryCategory = 'BOX_REPAIR' | 'PARKING' | 'FAST_REPAIR' | 'REWORKERS' | 'SUPPLY_PARTS' | 'KPI' | 'USER_MANAGEMENT' | 'SYSTEM' | 'HISTORY';

export interface HistoryLog {
  id: string;
  date: string;
  vin: string;
  action: string;
  user: string;
  details: string;
  category: HistoryCategory;
}

export interface ReworkMaterial {
  name: string;
  qty: number;
}

export interface ReworkSession {
  id: string;
  vin: string;
  user: string;
  startTime: string;
  endTime?: string;
  status: 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED';
  defectsCount: number;
  shop: string;
  observations: string;
  materials: ReworkMaterial[]; // New field
  notFinishedReason?: string;
}

export interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  recipientId?: string; // For DMs. If null/undefined, it's public
  text: string;
  timestamp: string;
}

export interface ProductionBatch {
  id: string;
  name: string; // New: Batch Name
  line: 'B-Line' | 'P-Line';
  totalQty: number;
  models: string[]; // List of models involved
  colors: Record<string, number>; // Color Name -> Qty
  createdAt: string;
  completedAt?: string; // New: When batch finished
  status: 'ACTIVE' | 'UPCOMING' | 'COMPLETED'; // New: Status
}

export const SHOPS = ['Body Shop', 'Paint Shop', 'General Assembly', 'Quality Technology', 'R&D'];

export const CAR_MODELS = ['B01 HEV', 'B01 PHEV19', 'B01 PHEV35', 'P3012', 'P11'];
export const COLORS = ['HAMILTON WHITE', 'SUN GOLD BLACK', 'NEBULA GREY', 'AYERS GREY', 'KU GREY', 'ATLANTIS BLUE'];

export const ALL_PERMISSIONS = [
  'Box repair', 'Parking', 'KPI', 'USER PERMISSION MANAGEMENT', 'HISTORY', 
  'SUPPLY PARTS', 'RENAME LANES', 'MANAGE SPOTS', 'REPAIR REQUEST', 
  'LINE REQUEST', 'REQUEST APPROVED', 'APPROVE REQUESTS', 'REWORKERS', 
  'REAL TIME', 'FAST REPAIR',
  'MANAGE_LAYOUT', // Rename lanes, add spots
  'ADD_LANE', // Add completely new lane
  'DELETE_LANE', // Delete entire lane
  'SET_PRIORITY', // Set vehicle priority
  'VIEW_REALTIME_STATUS', // Reworkers real time
  'MANAGE_LINES', // Add/Remove lines in Supply Parts
  'MANAGE_BATCH_QUEUE', // Add/Edit/Delete Batches (Admin functionality)
  'UPDATE_BATCH_PROGRESS', // Click "Finish 1" (Worker functionality)
  'ANDON' // Access Andon Screen
];