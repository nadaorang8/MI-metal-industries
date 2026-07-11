import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Input, Select, TextArea, Modal, Badge, EmptyState, Spinner } from '../components/ui';
import { formatCurrency, logActivity } from '../lib/utils';
import type { Employee, Department } from '../types';
import { Plus, Edit2, Trash2, Users, Search } from 'lucide-react';

const statusLabels: Record<string, string> = { active: 'نشط', inactive: 'غير نشط', suspended: 'موقوف' };

export default function Employees() {
  const { user, canEdit } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editEmp, setEditEmp] = useState<Employee | null>(null);
  const [form, setForm] = useState({
    name: '', national_id: '', phone: '', address: '', department_id: '',
    job_title: '', hire_date: '', base_salary: '0', allowances: '0',
  });

  const loadData = useCallback(async () => {
    const [empRes, deptRes] = await Promise.all([
      supabase.from('employees').select('*').order('name'),
      supabase.from('departments').select('*').order('sort_order'),
    ]);
    if (empRes.data) setEmployees(empRes.data as Employee[]);
    if (deptRes.data) setDepartments(deptRes.data as Department[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const filtered = employees.filter((e) => !search || e.name.includes(search) || (e.phone || '').includes(search));

  const openAdd = () => {
    setEditEmp(null);
    setForm({ name: '', national_id: '', phone: '', address: '', department_id: '', job_title: '', hire_date: '', base_salary: '0', allowances: '0' });
    setShowModal(true);
  };

  const openEdit = (emp: Employee) => {
    setEditEmp(emp);
    setForm({
      name: emp.name, national_id: emp.national_id || '', phone: emp.phone || '', address: emp.address || '',
      department_id: emp.department_id || '', job_title: emp.job_title || '', hire_date: emp.hire_date || '',
      base_salary: String(emp.base_salary), allowances: String(emp.allowances),
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name) return;
    const payload = {
      name: form.name, national_id: form.national_id || null, phone: form.phone || null,
      address: form.address || null, department_id: form.department_id || null,
      job_title: form.job_title || null, hire_date: form.hire_date || null,
      base_salary: parseFloat(form.base_salary) || 0, allowances: parseFloat(form.allowances) || 0,
      insurance: 0, status: 'active',
    };

    if (editEmp) {
      const { error } = await supabase.from('employees').update(payload).eq('id', editEmp.id);
      if (error) { alert('خطأ: ' + error.message); return; }
    } else {
      const { error } = await supabase.from('employees').insert(payload);
      if (error) { alert('خطأ: ' + error.message); return; }
    }

    await logActivity(user?.id || null, user?.full_name || null, `${editEmp ? 'تعديل' : 'إضافة'} عامل: ${form.name}`, 'hr');
    setShowModal(false);
    loadData();
  };

  const handleDelete = async (emp: Employee) => {
    if (!confirm(`حذف العامل "${emp.name}"؟`)) return;
    const { error } = await supabase.from('employees').delete().eq('id', emp.id);
    if (error) { alert('لا يمكن حذف هذا العامل'); return; }
    loadData();
  };

  if (loading) return <Spinner />;

  return (
    <div dir="rtl">
      <PageHeader title="الموظفون" subtitle="إدارة بيانات الموظفين"
        actions={canEdit && <Button onClick={openAdd}><Plus className="w-4 h-4" /> موظف جديد</Button>} />

      <Card className="p-4 mb-4">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="بحث..."
            className="w-full pr-11 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none" />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={Users} title="لا يوجد موظفون" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الاسم</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">القسم</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الوظيفة</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الهاتف</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">المرتب الأساسي</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">البدلات</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الحالة</th>
                  {canEdit && <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إجراءات</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-medium text-slate-700">{emp.name}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{departments.find((d) => d.id === emp.department_id)?.name || '-'}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{emp.job_title || '-'}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{emp.phone || '-'}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{formatCurrency(emp.base_salary)}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{formatCurrency(emp.allowances)}</td>
                    <td className="px-4 py-3"><Badge variant={emp.status === 'active' ? 'success' : 'danger'}>{statusLabels[emp.status]}</Badge></td>
                    {canEdit && (
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button onClick={() => openEdit(emp)} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg"><Edit2 className="w-4 h-4" /></button>
                          <button onClick={() => handleDelete(emp)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editEmp ? 'تعديل عامل' : 'عامل جديد'}>
        <div className="space-y-4">
          <Input label="الاسم" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
          <div className="grid grid-cols-2 gap-4">
            <Input label="الرقم القومي" value={form.national_id} onChange={(v) => setForm({ ...form, national_id: v })} />
            <Input label="الهاتف" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Select label="القسم" value={form.department_id} onChange={(v) => setForm({ ...form, department_id: v })}
              options={departments.map((d) => ({ value: d.id, label: d.name }))} placeholder="اختر قسم..." />
            <Input label="الوظيفة" value={form.job_title} onChange={(v) => setForm({ ...form, job_title: v })} />
          </div>
          <Input label="تاريخ التعيين" type="date" value={form.hire_date} onChange={(v) => setForm({ ...form, hire_date: v })} />
          <TextArea label="العنوان" value={form.address} onChange={(v) => setForm({ ...form, address: v })} />
          <div className="grid grid-cols-2 gap-4">
            <Input label="المرتب الأساسي" type="number" value={form.base_salary} onChange={(v) => setForm({ ...form, base_salary: v })} />
            <Input label="البدلات" type="number" value={form.allowances} onChange={(v) => setForm({ ...form, allowances: v })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>إلغاء</Button>
            <Button onClick={handleSave}>{editEmp ? 'حفظ' : 'إضافة'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
