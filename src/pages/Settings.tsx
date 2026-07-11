import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Input, Select, Modal, Badge, Spinner } from '../components/ui';
import { logActivity } from '../lib/utils';
import type { CompanySettings, AppUser, Department, UserPermission } from '../types';
import {
  Building2, Users, Layers, Save, Plus, Edit2,
  Trash2, Upload, Lock, Palette, Shield,
} from 'lucide-react';

type Tab = 'company' | 'departments' | 'users' | 'permissions';

const SCREENS = [
  { key: 'dashboard', label: 'لوحة التحكم' },
  { key: 'chart-of-accounts', label: 'شجرة الحسابات' },
  { key: 'journal', label: 'القيود اليومية' },
  { key: 'statements', label: 'القوائم المالية' },
  { key: 'account-statement', label: 'كشوف الحسابات' },
  { key: 'items', label: 'الأصناف' },
  { key: 'stock', label: 'حركة المخزون' },
  { key: 'bom', label: 'شجرة الإنتاج' },
  { key: 'customers', label: 'العملاء' },
  { key: 'suppliers', label: 'الموردون' },
  { key: 'sales-invoices', label: 'فواتير البيع' },
  { key: 'purchase-invoices', label: 'فواتير الشراء' },
  { key: 'projects', label: 'المشاريع' },
  { key: 'purchase-requests', label: 'طلبات الشراء' },
  { key: 'production-orders', label: 'أوامر التشغيل' },
  { key: 'production-reports', label: 'تقارير الإنتاج' },
  { key: 'employees', label: 'الموظفون' },
  { key: 'payroll', label: 'المرتبات' },
  { key: 'calendar', label: 'التقويم' },
  { key: 'settings', label: 'الإعدادات' },
];

export default function Settings() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('company');
  const [company, setCompany] = useState<CompanySettings | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [editDept, setEditDept] = useState<Department | null>(null);
  const [editUser, setEditUser] = useState<AppUser | null>(null);
  const [permUser, setPermUser] = useState<AppUser | null>(null);
  const [permissions, setPermissions] = useState<UserPermission[]>([]);
  const [permLoading, setPermLoading] = useState(false);

  const [deptForm, setDeptForm] = useState({ name: '', name_en: '', type: 'production', sort_order: '0' });
  const [userForm, setUserForm] = useState({
    username: '', password: '', full_name: '', role: 'user', department_id: '', is_active: true,
  });

  const loadData = useCallback(async () => {
    const [compRes, deptRes, userRes] = await Promise.all([
      supabase.from('company_settings').select('*').maybeSingle(),
      supabase.from('departments').select('*').order('sort_order'),
      supabase.from('app_users').select('*').order('created_at'),
    ]);
    if (compRes.data) setCompany(compRes.data as CompanySettings);
    if (deptRes.data) setDepartments(deptRes.data as Department[]);
    if (userRes.data) setUsers(userRes.data as AppUser[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('حجم الصورة يجب ألا يتجاوز 2 ميجابايت');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCompany({ ...company!, logo: reader.result as string });
    };
    reader.readAsDataURL(file);
  };

  const saveCompany = async () => {
    setSaving(true);
    const { error } = await supabase.from('company_settings').update({
      name: company?.name,
      name_en: company?.name_en,
      logo: company?.logo,
      address: company?.address,
      phone: company?.phone,
      email: company?.email,
      tax_number: company?.tax_number,
      commercial_register: company?.commercial_register,
      currency: company?.currency,
      brand_color: company?.brand_color,
      updated_at: new Date().toISOString(),
    }).eq('id', company?.id);
    if (error) { alert('خطأ: ' + error.message); }
    else {
      const color = company?.brand_color || '#c10b0b';
      document.documentElement.style.setProperty('--brand-color', color);
      try {
        localStorage.setItem('erp_branding', JSON.stringify({
          brand_color: color,
          logo: company?.logo || null,
          name_en: company?.name_en || null,
          name: company?.name || null,
        }));
      } catch {}
      alert('تم الحفظ بنجاح');
    }
    setSaving(false);
  };

  const handleSaveDept = async () => {
    if (!deptForm.name) return;
    const payload = {
      name: deptForm.name,
      name_en: deptForm.name_en || null,
      type: deptForm.type,
      sort_order: parseInt(deptForm.sort_order) || 0,
    };
    if (editDept) {
      await supabase.from('departments').update(payload).eq('id', editDept.id);
    } else {
      await supabase.from('departments').insert(payload);
    }
    setShowDeptModal(false);
    setDeptForm({ name: '', name_en: '', type: 'production', sort_order: '0' });
    loadData();
  };

  const handleSaveUser = async () => {
    if (!userForm.username || !userForm.full_name) return;

    if (editUser) {
      const updates: any = {
        full_name: userForm.full_name,
        role: userForm.role,
        department_id: userForm.department_id || null,
        is_active: userForm.is_active,
        updated_at: new Date().toISOString(),
      };
      if (userForm.password) {
        const { data: hash } = await supabase.rpc('hash_password', { plain_password: userForm.password });
        if (hash) updates.password_hash = hash;
      }
      await supabase.from('app_users').update(updates).eq('id', editUser.id);
    } else {
      if (!userForm.password) {
        alert('يجب إدخال كلمة سر للمستخدم الجديد');
        return;
      }
      const { data: hash } = await supabase.rpc('hash_password', { plain_password: userForm.password });
      if (!hash) { alert('خطأ في تشفير كلمة السر'); return; }

      await supabase.from('app_users').insert({
        username: userForm.username,
        password_hash: hash,
        full_name: userForm.full_name,
        role: userForm.role,
        department_id: userForm.department_id || null,
        is_active: userForm.is_active,
        is_protected: false,
      });
    }

    await logActivity(user?.id || null, user?.full_name || null, `${editUser ? 'تعديل' : 'إضافة'} مستخدم: ${userForm.username}`, 'settings');
    setShowUserModal(false);
    setUserForm({ username: '', password: '', full_name: '', role: 'user', department_id: '', is_active: true });
    loadData();
  };

  const handleDeleteUser = async (u: AppUser) => {
    if (u.is_protected) {
      alert('لا يمكن حذف هذا المستخدم المحمي');
      return;
    }
    if (!confirm(`حذف المستخدم "${u.username}"؟`)) return;
    await supabase.from('app_users').delete().eq('id', u.id);
    loadData();
  };

  const openPermModal = async (u: AppUser) => {
    setPermUser(u);
    setPermLoading(true);
    const { data } = await supabase.from('user_permissions').select('*').eq('user_id', u.id);
    setPermissions((data as UserPermission[]) || []);
    setPermLoading(false);
  };

  const savePermissions = async () => {
    if (!permUser) return;
    await supabase.from('user_permissions').delete().eq('user_id', permUser.id);
    const valid = permissions.filter((p) => p.can_create || p.can_edit || p.can_delete);
    if (valid.length > 0) {
      await supabase.from('user_permissions').insert(valid.map((p) => ({
        user_id: permUser.id,
        module: p.module,
        can_create: p.can_create,
        can_edit: p.can_edit,
        can_delete: p.can_delete,
      })));
    }
    await logActivity(user?.id || null, user?.full_name || null, `تعديل صلاحيات ${permUser.full_name}`, 'settings');
    setPermUser(null);
  };

  const handleDeleteDept = async (d: Department) => {
    if (!confirm(`حذف القسم "${d.name}"؟`)) return;
    const { error } = await supabase.from('departments').delete().eq('id', d.id);
    if (error) { alert('لا يمكن حذف هذا القسم'); return; }
    loadData();
  };

  const brandColor = company?.brand_color || '#c10b0b';

  if (loading) return <Spinner />;

  return (
    <div dir="rtl">
      <PageHeader title="الإعدادات" subtitle="إدارة بيانات الشركة والأقسام والمستخدمين" />

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        <button onClick={() => setTab('company')} className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${tab === 'company' ? 'text-white' : 'bg-white text-slate-600 hover:bg-slate-100'}`} style={tab === 'company' ? { backgroundColor: brandColor } : {}}>
          <Building2 className="w-4 h-4 inline ml-1" /> بيانات الشركة
        </button>
        <button onClick={() => setTab('departments')} className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${tab === 'departments' ? 'text-white' : 'bg-white text-slate-600 hover:bg-slate-100'}`} style={tab === 'departments' ? { backgroundColor: brandColor } : {}}>
          <Layers className="w-4 h-4 inline ml-1" /> الأقسام
        </button>
        <button onClick={() => setTab('users')} className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${tab === 'users' ? 'text-white' : 'bg-white text-slate-600 hover:bg-slate-100'}`} style={tab === 'users' ? { backgroundColor: brandColor } : {}}>
          <Users className="w-4 h-4 inline ml-1" /> المستخدمون
        </button>
        <button onClick={() => setTab('permissions')} className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${tab === 'permissions' ? 'text-white' : 'bg-white text-slate-600 hover:bg-slate-100'}`} style={tab === 'permissions' ? { backgroundColor: brandColor } : {}}>
          <Shield className="w-4 h-4 inline ml-1" /> الأدوار والصلاحيات
        </button>
      </div>

      {/* Company Tab */}
      {tab === 'company' && company && (
        <Card className="p-6">
          <div className="space-y-4">
            {/* Logo */}
            <div className="flex items-center gap-6">
              <div className="w-32 h-32 bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200 flex items-center justify-center overflow-hidden">
                {company.logo ? (
                  <img src={company.logo} alt="logo" className="w-full h-full object-contain" />
                ) : (
                  <Building2 className="w-12 h-12 text-slate-300" />
                )}
              </div>
              <div>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700 mb-2 block">شعار الشركة (يظهر كأيقونة للتطبيق وفي الفواتير)</span>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" id="logo-upload" />
                  <label htmlFor="logo-upload" className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm transition-colors">
                    <Upload className="w-4 h-4" /> رفع شعار
                  </label>
                </label>
                <p className="text-xs text-slate-400 mt-2">يظهر في الفواتير والتقارير بالألوان (حد أقصى 2 ميجابايت)</p>
                {company.logo && (
                  <button onClick={() => setCompany({ ...company, logo: null })} className="text-xs text-red-500 hover:text-red-700 mt-1">حذف الشعار</button>
                )}
              </div>
            </div>

            {/* Brand Color */}
            <div className="flex items-center gap-4 p-4 bg-slate-50 rounded-xl">
              <Palette className="w-6 h-6 text-slate-500" />
              <div className="flex-1">
                <label className="block text-sm font-medium text-slate-700 mb-1.5">لون العلامة التجارية</label>
                <p className="text-xs text-slate-400 mb-2">يظهر في الأزرار والقوائم والتطبيق</p>
              </div>
              <input
                type="color"
                value={brandColor}
                onChange={(e) => setCompany({ ...company, brand_color: e.target.value })}
                className="w-16 h-16 rounded-xl border-2 border-slate-200 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input label="اسم الشركة (إنجليزي)" value={company.name_en || ''} onChange={(v) => setCompany({ ...company, name_en: v })} placeholder="M.I. Metal Industries" />
              <Input label="الاسم بالعربية" value={company.name} onChange={(v) => setCompany({ ...company, name: v })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input label="الهاتف" value={company.phone || ''} onChange={(v) => setCompany({ ...company, phone: v })} />
              <Input label="البريد الإلكتروني" value={company.email || ''} onChange={(v) => setCompany({ ...company, email: v })} />
            </div>
            <Input label="العنوان" value={company.address || ''} onChange={(v) => setCompany({ ...company, address: v })} />
            <div className="grid grid-cols-2 gap-4">
              <Input label="الرقم الضريبي" value={company.tax_number || ''} onChange={(v) => setCompany({ ...company, tax_number: v })} />
              <Input label="السجل التجاري" value={company.commercial_register || ''} onChange={(v) => setCompany({ ...company, commercial_register: v })} />
            </div>
            <Input label="العملة" value={company.currency} onChange={(v) => setCompany({ ...company, currency: v })} />

            <div className="flex justify-end">
              <Button onClick={saveCompany} disabled={saving}>
                <Save className="w-4 h-4" /> {saving ? 'جاري الحفظ...' : 'حفظ'}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Departments Tab */}
      {tab === 'departments' && (
        <div>
          <div className="mb-4">
            <Button onClick={() => { setEditDept(null); setDeptForm({ name: '', name_en: '', type: 'production', sort_order: '0' }); setShowDeptModal(true); }}>
              <Plus className="w-4 h-4" /> قسم جديد
            </Button>
          </div>
          <Card className="overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الاسم</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">النوع</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الترتيب</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {departments.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-medium text-slate-700">{d.name}</td>
                    <td className="px-4 py-3"><Badge variant={d.type === 'production' ? 'info' : 'default'}>{d.type === 'production' ? 'إنتاج' : 'إدارة'}</Badge></td>
                    <td className="px-4 py-3 text-sm text-slate-600 font-num">{d.sort_order}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => { setEditDept(d); setDeptForm({ name: d.name, name_en: d.name_en || '', type: d.type, sort_order: String(d.sort_order) }); setShowDeptModal(true); }} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg"><Edit2 className="w-4 h-4" /></button>
                        <button onClick={() => handleDeleteDept(d)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Modal open={showDeptModal} onClose={() => setShowDeptModal(false)} title={editDept ? 'تعديل قسم' : 'قسم جديد'}>
            <div className="space-y-4">
              <Input label="الاسم" value={deptForm.name} onChange={(v) => setDeptForm({ ...deptForm, name: v })} required />
              <Input label="الاسم بالإنجليزية" value={deptForm.name_en} onChange={(v) => setDeptForm({ ...deptForm, name_en: v })} />
              <div className="grid grid-cols-2 gap-4">
                <Select label="النوع" value={deptForm.type} onChange={(v) => setDeptForm({ ...deptForm, type: v })}
                  options={[{ value: 'production', label: 'إنتاج' }, { value: 'management', label: 'إدارة' }]} />
                <Input label="الترتيب" type="number" value={deptForm.sort_order} onChange={(v) => setDeptForm({ ...deptForm, sort_order: v })} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setShowDeptModal(false)}>إلغاء</Button>
                <Button onClick={handleSaveDept}>حفظ</Button>
              </div>
            </div>
          </Modal>
        </div>
      )}

      {/* Users Tab */}
      {tab === 'users' && (
        <div>
          <div className="mb-4">
            <Button onClick={() => { setEditUser(null); setUserForm({ username: '', password: '', full_name: '', role: 'user', department_id: '', is_active: true }); setShowUserModal(true); }}>
              <Plus className="w-4 h-4" /> مستخدم جديد
            </Button>
          </div>
          <Card className="overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">اسم المستخدم</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الاسم الكامل</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الصلاحية</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">القسم</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الحالة</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-medium text-slate-700">
                      <div className="flex items-center gap-2">
                        {u.username}
                        {u.is_protected && <Lock className="w-3 h-3 text-amber-500" />}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-700">{u.full_name}</td>
                    <td className="px-4 py-3">
                      <Badge variant={u.role === 'owner' ? 'danger' : u.role === 'admin' ? 'info' : 'default'}>
                        {u.role === 'owner' ? 'مالك' : u.role === 'admin' ? 'مدير' : 'مستخدم'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">{departments.find((d) => d.id === u.department_id)?.name || '-'}</td>
                    <td className="px-4 py-3"><Badge variant={u.is_active ? 'success' : 'danger'}>{u.is_active ? 'نشط' : 'موقوف'}</Badge></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        {!u.is_protected && (
                          <>
                            <button onClick={() => { setEditUser(u); setUserForm({ username: u.username, password: '', full_name: u.full_name, role: u.role, department_id: u.department_id || '', is_active: u.is_active }); setShowUserModal(true); }} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg"><Edit2 className="w-4 h-4" /></button>
                            <button onClick={() => handleDeleteUser(u)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Modal open={showUserModal} onClose={() => setShowUserModal(false)} title={editUser ? 'تعديل مستخدم' : 'مستخدم جديد'}>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Input label="اسم المستخدم" value={userForm.username} onChange={(v) => setUserForm({ ...userForm, username: v })} required disabled={!!editUser} />
                <Input label="الاسم الكامل" value={userForm.full_name} onChange={(v) => setUserForm({ ...userForm, full_name: v })} required />
              </div>
              <Input label={editUser ? "كلمة السر (اتركها فارغة لعدم التغيير)" : "كلمة السر"} type="password" value={userForm.password} onChange={(v) => setUserForm({ ...userForm, password: v })} required={!editUser} />
              <div className="grid grid-cols-2 gap-4">
                <Select label="الصلاحية" value={userForm.role} onChange={(v) => setUserForm({ ...userForm, role: v })}
                  options={[
                    { value: 'user', label: 'مستخدم' },
                    { value: 'admin', label: 'مدير (قراءة فقط)' },
                  ]} />
                <Select label="القسم" value={userForm.department_id} onChange={(v) => setUserForm({ ...userForm, department_id: v })}
                  options={departments.map((d) => ({ value: d.id, label: d.name }))} placeholder="اختر قسم..." />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={userForm.is_active} onChange={(e) => setUserForm({ ...userForm, is_active: e.target.checked })} className="w-5 h-5 accent-amber-600" />
                <span className="text-sm font-medium text-slate-700">نشط</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setShowUserModal(false)}>إلغاء</Button>
                <Button onClick={handleSaveUser}>حفظ</Button>
              </div>
            </div>
          </Modal>
        </div>
      )}
      {/* Permissions Tab */}
      {tab === 'permissions' && (
        <div>
          <Card className="p-4 mb-4 bg-slate-50 border-slate-200">
            <p className="text-sm text-slate-600">
              <Shield className="w-4 h-4 inline ml-1 text-amber-600" />
              حدد صلاحيات كل مستخدم على كل شاشة: إنشاء، تعديل، حذف. المالك والمدير لديهم صلاحيات كاملة تلقائياً.
            </p>
          </Card>
          <Card className="overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">اسم المستخدم</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الاسم الكامل</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الدور</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">الصلاحيات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-medium text-slate-700">{u.username}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{u.full_name}</td>
                    <td className="px-4 py-3">
                      <Badge variant={u.role === 'owner' ? 'danger' : u.role === 'admin' ? 'info' : 'default'}>
                        {u.role === 'owner' ? 'مالك' : u.role === 'admin' ? 'مدير' : 'مستخدم'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {u.role === 'user' ? (
                        <button onClick={() => openPermModal(u)} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg" title="تعديل الصلاحيات">
                          <Edit2 className="w-4 h-4" />
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">صلاحيات كاملة</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Modal open={!!permUser} onClose={() => setPermUser(null)} title={`صلاحيات: ${permUser?.full_name || ''}`} size="lg">
            {permLoading ? <Spinner /> : (
              <div className="space-y-4">
                <p className="text-sm text-slate-500">حدد الإجراءات المسموحة لكل شاشة:</p>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الشاشة</th>
                        <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إنشاء</th>
                        <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">تعديل</th>
                        <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">حذف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {SCREENS.map((mod) => {
                        const perm = permissions.find((p) => p.module === mod.key);
                        const getPerm = (field: 'can_create' | 'can_edit' | 'can_delete') => perm ? perm[field] : false;
                        const toggle = (field: 'can_create' | 'can_edit' | 'can_delete') => {
                          const existing = permissions.find((p) => p.module === mod.key);
                          if (existing) {
                            setPermissions(permissions.map((p) =>
                              p.module === mod.key ? { ...p, [field]: !p[field] } : p
                            ));
                          } else {
                            const newPerm: UserPermission = {
                              id: '', user_id: permUser!.id, module: mod.key,
                              can_create: false, can_edit: false, can_delete: false,
                            };
                            newPerm[field] = true;
                            setPermissions([...permissions, newPerm]);
                          }
                        };
                        return (
                          <tr key={mod.key} className="hover:bg-slate-50">
                            <td className="px-4 py-3 text-sm font-medium text-slate-700">{mod.label}</td>
                            <td className="px-4 py-3 text-center">
                              <input type="checkbox" checked={getPerm('can_create')} onChange={() => toggle('can_create')}
                                className="w-5 h-5 accent-amber-600 cursor-pointer" />
                            </td>
                            <td className="px-4 py-3 text-center">
                              <input type="checkbox" checked={getPerm('can_edit')} onChange={() => toggle('can_edit')}
                                className="w-5 h-5 accent-amber-600 cursor-pointer" />
                            </td>
                            <td className="px-4 py-3 text-center">
                              <input type="checkbox" checked={getPerm('can_delete')} onChange={() => toggle('can_delete')}
                                className="w-5 h-5 accent-amber-600 cursor-pointer" />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="secondary" onClick={() => setPermUser(null)}>إلغاء</Button>
                  <Button onClick={savePermissions}>حفظ الصلاحيات</Button>
                </div>
              </div>
            )}
          </Modal>
        </div>
      )}
    </div>
  );
}
