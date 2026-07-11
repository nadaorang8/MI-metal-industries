import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Input, Select, TextArea, Modal, Badge, EmptyState, Spinner } from '../components/ui';
import { formatCurrency, formatDate, todayISO, logActivity } from '../lib/utils';
import type { Project, Customer, Item, ProjectRequirement } from '../types';
import { Plus, Edit2, Trash2, Building2, Eye, Search } from 'lucide-react';

const statusLabels: Record<string, string> = { active: 'نشط', completed: 'مكتمل', cancelled: 'ملغي' };
const statusColors: Record<string, string> = { active: 'success', completed: 'info', cancelled: 'danger' };

export default function Projects() {
  const { user, canEdit } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editProj, setEditProj] = useState<Project | null>(null);
  const [viewProj, setViewProj] = useState<Project | null>(null);
  const [requirements, setRequirements] = useState<ProjectRequirement[]>([]);
  const [form, setForm] = useState({ name: '', customer_id: '', start_date: todayISO(), end_date: '', contract_value: '0', status: 'active', description: '' });
  const [reqForm, setReqForm] = useState({ item_id: '', quantity_needed: '1' });
  const [search, setSearch] = useState('');

  const loadData = useCallback(async () => {
    const [projRes, custRes, itemRes] = await Promise.all([
      supabase.from('projects').select('*').order('created_at', { ascending: false }),
      supabase.from('customers').select('*').order('name'),
      supabase.from('items').select('*').eq('item_type', 'finished_good').order('name'),
    ]);
    if (projRes.data) setProjects(projRes.data as Project[]);
    if (custRes.data) setCustomers(custRes.data as Customer[]);
    if (itemRes.data) setItems(itemRes.data as Item[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const openAdd = () => {
    setEditProj(null);
    setForm({ name: '', customer_id: '', start_date: todayISO(), end_date: '', contract_value: '0', status: 'active', description: '' });
    setShowModal(true);
  };

  const openEdit = (p: Project) => {
    setEditProj(p);
    setForm({
      name: p.name, customer_id: p.customer_id || '', start_date: p.start_date || todayISO(),
      end_date: p.end_date || '', contract_value: String(p.contract_value), status: p.status, description: p.description || '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name) return;
    const payload = {
      name: form.name,
      customer_id: form.customer_id || null,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      contract_value: parseFloat(form.contract_value) || 0,
      status: form.status,
      description: form.description || null,
    };

    if (editProj) {
      const { error } = await supabase.from('projects').update(payload).eq('id', editProj.id);
      if (error) { alert('خطأ: ' + error.message); return; }
    } else {
      const { error } = await supabase.from('projects').insert(payload);
      if (error) { alert('خطأ: ' + error.message); return; }
    }

    await logActivity(user?.id || null, user?.full_name || null, `${editProj ? 'تعديل' : 'إضافة'} مشروع: ${form.name}`, 'sales');
    setShowModal(false);
    loadData();
  };

  const handleDelete = async (p: Project) => {
    if (!confirm(`حذف مشروع "${p.name}"؟`)) return;
    const { error } = await supabase.from('projects').delete().eq('id', p.id);
    if (error) { alert('لا يمكن حذف هذا المشروع'); return; }
    loadData();
  };

  const viewDetails = async (proj: Project) => {
    setViewProj(proj);
    const { data } = await supabase.from('project_requirements').select('*').eq('project_id', proj.id);
    if (data) setRequirements(data as ProjectRequirement[]);
  };

  const addRequirement = async () => {
    if (!viewProj || !reqForm.item_id) return;
    const { error } = await supabase.from('project_requirements').insert({
      project_id: viewProj.id,
      item_id: reqForm.item_id,
      quantity_needed: parseFloat(reqForm.quantity_needed) || 0,
      status: 'pending',
    });
    if (error) { alert('خطأ: ' + error.message); return; }
    setReqForm({ item_id: '', quantity_needed: '1' });
    viewDetails(viewProj);
  };

  if (loading) return <Spinner />;

  return (
    <div dir="rtl">
      <PageHeader title="المشاريع" subtitle="إدارة مشاريع المقاولات والخدمات"
        actions={canEdit && <Button onClick={openAdd}><Plus className="w-4 h-4" /> مشروع جديد</Button>} />

      <Card className="p-4 mb-4 no-print">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم المشروع، العميل..."
            className="w-full pr-11 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {projects.length === 0 ? (
          <EmptyState icon={Building2} title="لا توجد مشاريع" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">اسم المشروع</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">العميل</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">تاريخ البداية</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">قيمة التعاقد</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الحالة</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {projects.filter((p) => {
                  if (!search) return true;
                  const s = search.toLowerCase();
                  const cust = customers.find((c) => c.id === p.customer_id);
                  return p.name?.toLowerCase().includes(s) || (cust?.name || '').toLowerCase().includes(s);
                }).map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-medium text-slate-700">{p.name}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{customers.find((c) => c.id === p.customer_id)?.name || '-'}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{p.start_date ? formatDate(p.start_date) : '-'}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{formatCurrency(p.contract_value)}</td>
                    <td className="px-4 py-3"><Badge variant={statusColors[p.status] as any}>{statusLabels[p.status]}</Badge></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => viewDetails(p)} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg"><Eye className="w-4 h-4" /></button>
                        {canEdit && <button onClick={() => openEdit(p)} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg"><Edit2 className="w-4 h-4" /></button>}
                        {canEdit && <button onClick={() => handleDelete(p)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editProj ? 'تعديل مشروع' : 'مشروع جديد'}>
        <div className="space-y-4">
          <Input label="اسم المشروع" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
          <Select label="العميل" value={form.customer_id} onChange={(v) => setForm({ ...form, customer_id: v })}
            options={customers.map((c) => ({ value: c.id, label: c.name }))} placeholder="اختر عميل..." />
          <div className="grid grid-cols-2 gap-4">
            <Input label="تاريخ البداية" type="date" value={form.start_date} onChange={(v) => setForm({ ...form, start_date: v })} />
            <Input label="تاريخ النهاية" type="date" value={form.end_date} onChange={(v) => setForm({ ...form, end_date: v })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input label="قيمة التعاقد" type="number" value={form.contract_value} onChange={(v) => setForm({ ...form, contract_value: v })} />
            <Select label="الحالة" value={form.status} onChange={(v) => setForm({ ...form, status: v })}
              options={[{ value: 'active', label: 'نشط' }, { value: 'completed', label: 'مكتمل' }, { value: 'cancelled', label: 'ملغي' }]} />
          </div>
          <TextArea label="الوصف" value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>إلغاء</Button>
            <Button onClick={handleSave}>{editProj ? 'حفظ' : 'إضافة'}</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!viewProj} onClose={() => setViewProj(null)} title={`مشروع: ${viewProj?.name || ''}`} size="lg">
        {viewProj && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><span className="text-slate-500">العميل: </span><span className="font-medium text-slate-700">{customers.find((c) => c.id === viewProj.customer_id)?.name || '-'}</span></div>
              <div><span className="text-slate-500">قيمة التعاقد: </span><span className="font-medium text-slate-700">{formatCurrency(viewProj.contract_value)}</span></div>
              <div><span className="text-slate-500">تاريخ البداية: </span><span className="font-medium text-slate-700">{viewProj.start_date ? formatDate(viewProj.start_date) : '-'}</span></div>
              <div><span className="text-slate-500">الحالة: </span><Badge variant={statusColors[viewProj.status] as any}>{statusLabels[viewProj.status]}</Badge></div>
            </div>

            {viewProj.description && <p className="text-sm text-slate-600 p-3 bg-slate-50 rounded-xl">{viewProj.description}</p>}

            {/* Requirements */}
            <div>
              <h3 className="text-sm font-bold text-slate-700 mb-2">احتياجات المشروع</h3>
              {canEdit && (
                <div className="flex gap-2 mb-3">
                  <Select value={reqForm.item_id} onChange={(v) => setReqForm({ ...reqForm, item_id: v })}
                    options={items.map((i) => ({ value: i.id, label: i.name }))} placeholder="اختر صنف..." className="flex-1" />
                  <Input type="number" value={reqForm.quantity_needed} onChange={(v) => setReqForm({ ...reqForm, quantity_needed: v })} className="w-32" />
                  <Button size="sm" onClick={addRequirement}><Plus className="w-4 h-4" /></Button>
                </div>
              )}
              <table className="w-full border border-slate-200 rounded-xl overflow-hidden">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600">الصنف</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600">الكمية المطلوبة</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600">الكمية المنتجة</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600">الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {requirements.map((r) => (
                    <tr key={r.id} className="border-t border-slate-50">
                      <td className="px-3 py-2 text-sm text-slate-700">{items.find((i) => i.id === r.item_id)?.name || '-'}</td>
                      <td className="px-3 py-2 text-sm text-slate-600">{r.quantity_needed}</td>
                      <td className="px-3 py-2 text-sm text-slate-600">{r.quantity_produced}</td>
                      <td className="px-3 py-2"><Badge variant={r.status === 'completed' ? 'success' : r.status === 'in_progress' ? 'info' : 'warning'}>{r.status === 'completed' ? 'مكتمل' : r.status === 'in_progress' ? 'قيد التنفيذ' : 'معلق'}</Badge></td>
                    </tr>
                  ))}
                  {requirements.length === 0 && <tr><td colSpan={4} className="text-center py-4 text-sm text-slate-400">لا توجد احتياجات</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
