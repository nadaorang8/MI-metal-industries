import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Input, TextArea, Modal, EmptyState, Spinner } from '../components/ui';
import { formatCurrency, logActivity } from '../lib/utils';
import type { Supplier, Account } from '../types';
import { Plus, Edit2, Trash2, Truck, Search } from 'lucide-react';

export default function Suppliers() {
  const { user, canEdit } = useAuth();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editSup, setEditSup] = useState<Supplier | null>(null);
  const [form, setForm] = useState({ name: '', name_en: '', phone: '', email: '', address: '', tax_number: '', opening_balance: '0' });

  const loadData = useCallback(async () => {
    const [supRes, accRes] = await Promise.all([
      supabase.from('suppliers').select('*').order('name'),
      supabase.from('accounts').select('*').eq('is_active', true).eq('is_group', false).order('code'),
    ]);
    if (supRes.data) setSuppliers(supRes.data as Supplier[]);
    if (accRes.data) setAccounts(accRes.data as Account[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const filtered = suppliers.filter((s) => !search || s.name.includes(search) || (s.phone || '').includes(search));

  const openAdd = () => {
    setEditSup(null);
    setForm({ name: '', name_en: '', phone: '', email: '', address: '', tax_number: '', opening_balance: '0' });
    setShowModal(true);
  };

  const openEdit = (s: Supplier) => {
    setEditSup(s);
    setForm({
      name: s.name, name_en: s.name_en || '', phone: s.phone || '', email: s.email || '',
      address: s.address || '', tax_number: s.tax_number || '', opening_balance: String(s.opening_balance),
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name) return;

    if (editSup) {
      const { error } = await supabase.from('suppliers').update({
        name: form.name, name_en: form.name_en || null, phone: form.phone || null,
        email: form.email || null, address: form.address || null, tax_number: form.tax_number || null,
        opening_balance: parseFloat(form.opening_balance) || 0,
      }).eq('id', editSup.id);
      if (error) { alert('خطأ: ' + error.message); return; }
    } else {
      const supplierAccount = accounts.find((a) => a.code === '2001');
      const { error } = await supabase.from('suppliers').insert({
        name: form.name, name_en: form.name_en || null, phone: form.phone || null,
        email: form.email || null, address: form.address || null, tax_number: form.tax_number || null,
        opening_balance: parseFloat(form.opening_balance) || 0,
        account_id: supplierAccount?.id || null,
      });
      if (error) { alert('خطأ: ' + error.message); return; }
    }

    await logActivity(user?.id || null, user?.full_name || null, `${editSup ? 'تعديل' : 'إضافة'} مورد: ${form.name}`, 'purchasing');
    setShowModal(false);
    loadData();
  };

  const handleDelete = async (s: Supplier) => {
    if (!confirm(`حذف المورد "${s.name}"؟`)) return;
    const { error } = await supabase.from('suppliers').delete().eq('id', s.id);
    if (error) { alert('لا يمكن حذف هذا المورد'); return; }
    loadData();
  };

  if (loading) return <Spinner />;

  return (
    <div dir="rtl">
      <PageHeader title="الموردون" subtitle="إدارة بيانات الموردين"
        actions={canEdit && <Button onClick={openAdd}><Plus className="w-4 h-4" /> مورد جديد</Button>} />

      <Card className="p-4 mb-4">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="بحث..."
            className="w-full pr-11 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none" />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={Truck} title="لا يوجد موردون" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الاسم</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الهاتف</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">العنوان</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">رصيد افتتاحي</th>
                  {canEdit && <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إجراءات</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-medium text-slate-700">{s.name}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{s.phone || '-'}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{s.address || '-'}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{formatCurrency(s.opening_balance)}</td>
                    {canEdit && (
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button onClick={() => openEdit(s)} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg"><Edit2 className="w-4 h-4" /></button>
                          <button onClick={() => handleDelete(s)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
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

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editSup ? 'تعديل مورد' : 'مورد جديد'}>
        <div className="space-y-4">
          <Input label="الاسم" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
          <Input label="الاسم بالإنجليزية" value={form.name_en} onChange={(v) => setForm({ ...form, name_en: v })} />
          <div className="grid grid-cols-2 gap-4">
            <Input label="الهاتف" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
            <Input label="البريد الإلكتروني" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
          </div>
          <TextArea label="العنوان" value={form.address} onChange={(v) => setForm({ ...form, address: v })} />
          <div className="grid grid-cols-2 gap-4">
            <Input label="الرقم الضريبي" value={form.tax_number} onChange={(v) => setForm({ ...form, tax_number: v })} />
            <Input label="رصيد افتتاحي" type="number" value={form.opening_balance} onChange={(v) => setForm({ ...form, opening_balance: v })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>إلغاء</Button>
            <Button onClick={handleSave}>{editSup ? 'حفظ' : 'إضافة'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
