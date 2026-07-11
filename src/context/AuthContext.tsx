import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import type { AppUser, Department, UserPermission } from '../types';

interface AuthContextType {
  user: AppUser | null;
  department: Department | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  canEdit: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  isOwnerOrAdmin: boolean;
  permissions: UserPermission[];
  canCreate: (module: string) => boolean;
  canEditModule: (module: string) => boolean;
  canDelete: (module: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [department, setDepartment] = useState<Department | null>(null);
  const [permissions, setPermissions] = useState<UserPermission[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDepartment = useCallback(async (deptId: string | null) => {
    if (!deptId) {
      setDepartment(null);
      return;
    }
    const { data } = await supabase
      .from('departments')
      .select('*')
      .eq('id', deptId)
      .maybeSingle();
    setDepartment(data as Department | null);
  }, []);

  const loadPermissions = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from('user_permissions')
      .select('*')
      .eq('user_id', userId);
    if (data) setPermissions(data as UserPermission[]);
  }, []);

  useEffect(() => {
    const stored = sessionStorage.getItem('erp_user');
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as AppUser;
        setUser(parsed);
        loadDepartment(parsed.department_id);
        loadPermissions(parsed.id);
      } catch {
        sessionStorage.removeItem('erp_user');
      }
    }
    setLoading(false);
  }, [loadDepartment, loadPermissions]);

  const login = useCallback(async (username: string, password: string) => {
    const { data, error } = await supabase
      .from('app_users')
      .select('*')
      .eq('username', username)
      .eq('is_active', true)
      .maybeSingle();

    if (error || !data) {
      return { success: false, error: 'اسم المستخدم غير موجود أو غير نشط' };
    }

    const appUser = data as AppUser;

    const { data: valid } = await supabase.rpc('verify_password', {
      stored_hash: appUser.password_hash,
      plain_password: password,
    });

    if (!valid) {
      return { success: false, error: 'كلمة السر غير صحيحة' };
    }

    setUser(appUser);
    loadDepartment(appUser.department_id);
    loadPermissions(appUser.id);
    sessionStorage.setItem('erp_user', JSON.stringify(appUser));
    return { success: true };
  }, [loadDepartment, loadPermissions]);

  const logout = useCallback(() => {
    setUser(null);
    setDepartment(null);
    setPermissions([]);
    sessionStorage.removeItem('erp_user');
  }, []);

  const isOwner = user?.role === 'owner';
  const isAdmin = user?.role === 'admin';
  const isOwnerOrAdmin = isOwner || isAdmin;

  const canCreate = useCallback((module: string): boolean => {
    if (isOwnerOrAdmin) return true;
    const perm = permissions.find((p) => p.module === module);
    return perm?.can_create || false;
  }, [isOwnerOrAdmin, permissions]);

  const canEditModule = useCallback((module: string): boolean => {
    if (isOwnerOrAdmin) return true;
    const perm = permissions.find((p) => p.module === module);
    return perm?.can_edit || false;
  }, [isOwnerOrAdmin, permissions]);

  const canDelete = useCallback((module: string): boolean => {
    if (isOwnerOrAdmin) return true;
    const perm = permissions.find((p) => p.module === module);
    return perm?.can_delete || false;
  }, [isOwnerOrAdmin, permissions]);

  const value: AuthContextType = {
    user,
    department,
    loading,
    login,
    logout,
    canEdit: user?.role === 'owner' || user?.role === 'user',
    isOwner,
    isAdmin,
    isOwnerOrAdmin,
    permissions,
    canCreate,
    canEditModule,
    canDelete,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
