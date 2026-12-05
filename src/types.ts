export interface Employee {
  id: string;
  name: string;
  department: string;
  position: string;
  type: 'permanent' | 'contract' | 'intern' | 'retired';
  status: 'available' | 'on_leave' | 'inactive';
  registrationNumber: string;
  leaveEndDate?: string;
  email?: string;
  avatar?: string;
  address?: string;
  gender?: 'male' | 'female';
  bloodGroup?: string;
  phone?: string;
  birthDate?: string;
  hireDate?: string;
  missionEligible?: boolean;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'status_change' | 'deadline' | 'system';
  isRead: boolean;
  createdAt: string;
  missionId?: string;
}

export interface Mission {
  id: string;
  employeeId: string;
  employeeName: string;
  employeePosition: string;
  employeeDepartment?: string;
  type: 'monthly' | 'special';
  nature: string;
  locations: string[];
  transportMode: string;
  startDate: string;
  endDate: string;
  isIndefinite?: boolean;
  status: 'planned' | 'active' | 'completed' | 'cancelled';
  reference: string;
  notes?: string;
  createdAt: string;
}

export type OperationType = 'create' | 'update' | 'delete' | 'list' | 'get' | 'write';

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  }
}
