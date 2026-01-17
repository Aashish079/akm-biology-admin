export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
}

export const getStoredUser = (): AdminUser | null => {
  if (typeof window === 'undefined') return null;
  
  const userData = localStorage.getItem('admin_user');
  if (!userData) return null;
  
  try {
    return JSON.parse(userData);
  } catch {
    return null;
  }
};

export const getStoredToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('admin_token');
};

export const setAuthData = (token: string, user: AdminUser): void => {
  localStorage.setItem('admin_token', token);
  localStorage.setItem('admin_user', JSON.stringify(user));
};

export const clearAuthData = (): void => {
  localStorage.removeItem('admin_token');
  localStorage.removeItem('admin_user');
};

export const isAdmin = (user: AdminUser | null): boolean => {
  return user?.role === 'admin';
};
