const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

interface ApiOptions extends RequestInit {
  skipAuth?: boolean;
}

export async function apiClient<T = unknown>(endpoint: string, options: ApiOptions = {}): Promise<T> {
  const { skipAuth = false, ...fetchOptions } = options;
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...fetchOptions,
    headers: {
      'Content-Type': 'application/json',
      ...(!skipAuth && token && { Authorization: `Bearer ${token}` }),
      ...fetchOptions.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'An error occurred' }));
    throw new Error(error.detail || `API Error: ${response.status}`);
  }

  return response.json();
}

// Auth
export interface LoginResponse {
  access_token: string;
  token_type: string;
  message?: string;
  user?: UserInfo;
}

export interface UserInfo {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
}

export const adminLogin = async (email: string, password: string): Promise<{ access_token: string; user: UserInfo }> => {
  const formData = new URLSearchParams();
  formData.append('email', email);
  formData.append('password', password);

  const response = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Invalid credentials' }));
    throw new Error(error.detail || 'Login failed');
  }

  const data: LoginResponse = await response.json();
  
  // User info is now included in the login response
  if (!data.user) {
    throw new Error('User info not found in response');
  }
  
  return {
    access_token: data.access_token,
    user: data.user,
  };
};

// Students/Users
export interface StudentProfile {
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  location: string | null;
}

export interface PaymentProof {
  id: string;
  file_path: string;
  status: 'pending' | 'approved' | 'rejected';
  submitted_at: string;
}

export interface Student {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
  student_profile: StudentProfile | null;
  payment_proof: PaymentProof | null;
}

export interface Pagination {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface StudentsResponse {
  message: string;
  data: Student[];
  pagination: Pagination;
}

export const getStudents = (page: number = 1, limit: number = 10, status: string = 'all') =>
  apiClient<StudentsResponse>(`/admin/students?page=${page}&limit=${limit}&status=${status}`);

export const verifyStudent = (userId: string, action: 'approve' | 'reject', reason: string = '') =>
  apiClient(`/admin/verify/${userId}?action=${action}&reason=${encodeURIComponent(reason)}`, {
    method: 'POST',
  });

// Dashboard Stats
export interface DashboardStats {
  totalStudents: number;
  pendingApprovals: number;
  approvedStudents: number;
  rejectedStudents: number;
}

export const getDashboardStats = async (): Promise<DashboardStats> => {
  const [all, pending, approved, rejected] = await Promise.all([
    getStudents(1, 1, 'all'),
    getStudents(1, 1, 'pending'),
    getStudents(1, 1, 'approved'),
    getStudents(1, 1, 'rejected'),
  ]);

  return {
    totalStudents: all.pagination.totalItems,
    pendingApprovals: pending.pagination.totalItems,
    approvedStudents: approved.pagination.totalItems,
    rejectedStudents: rejected.pagination.totalItems,
  };
};
