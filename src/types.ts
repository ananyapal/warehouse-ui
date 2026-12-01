export type Role = "admin" | "auditor" | "technician";

export interface User {
  id: number;
  username: string;
  role: Role;
  is_active: boolean;
}

export interface LoginResponse {
  token: string;
  username: string;
  role: Role;
}

export interface CurrentUser {
  id: number;
  username: string;
  role: Role;
}

export interface Pallet {
  id: number;
  pallet_number: string;
  barcode: string;
  product_name: string;
  quantity: number;
  loaded_at: string;
}

export interface Location {
  id: number;
  code: string;
  is_transfer_point: boolean;
  pallet: Pallet | null;
}

export interface Shuttle {
  identifier: string;
  status: string;
  battery_percentage: number;
}

export interface OccupancyRecord {
  date: string;
  occupied_count: number | null;
  free_count: number | null;
}

export interface Dashboard {
  capacity: number;
  occupied_count: number;
  free_count: number;
  history: OccupancyRecord[];
}

export interface LoadPalletInput {
  pallet_number: string;
  barcode: string;
  product_name: string;
  quantity: number;
  destination: string;
}

export interface CreateUserInput {
  username: string;
  password: string;
  role: "auditor" | "technician";
}

export interface UpdateUserInput {
  role?: "auditor" | "technician";
  is_active?: boolean;
}