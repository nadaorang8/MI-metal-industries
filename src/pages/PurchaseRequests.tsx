import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Input, TextArea, Modal, Badge, EmptyState, Spinner } from '../components/ui';
import { formatNumber, formatDate, todayISO, generateDocNumber, logActivity } from '../lib/utils';
import type { PurchaseRequest, Item } from '../types';
import { Plus, ClipboardList, CheckCircle, Trash2, Search, Edit2 } from 'lucide-react';

const statusLabels: Record<string, string> = { pending: 'معلق', purchased: 'تم الشراء', partial: 'شراء جزئي', cancelled: 'ملغي' };
const statusColors: Record<string, string> = { pending: 'warning', purchased: 'success', partial: 'info', cancelled: 'danger' };

export default function PurchaseRequests() {
  const { user, canEdit, canEditModule, canDelete } = useAuth();
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editReq, setEditReq] = useState<PurchaseRequest | null>(null);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ request_date: todayISO(), item_id: '', quantity_requested: '1', notes: '' });

  const loadData = useCallback(async () => {
    const [reqRes, itemRes] = await Promise.all([
      supabase.from('purchase_requests').select('*').order('request_date', { ascending: false }).limit(100),
      supabase.from('items').select('*').eq('is_active', true).order('name'),
    ]);
    if (reqRes.data) setRequests(reqRes.data as PurchaseRequest[]);
    if (itemRes.data) setItems(itemRes.data as Item[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const openAdd = () => {
    setEditReq(null);
    setForm({ request_date: todayISO(), item_id: '', quantity_requested: '1', notes: '' });
    setShowModal(true);
  };

  const openEdit = (req: PurchaseRequest) => {
    setEditReq(req);
    setForm({
      request_date: req.request_date,
      item_id: req.item_id,
      quantity_requested: String(req.quantity_requested),
      notes: req.notes || '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.item_id) return;
    if (editReq) {
      const { error } = await supabase.from('purchase_requests').update({
        request_date: form.request_date,
        item_id: form.item_id,
        quantity_requested: parseFloat(form.quantity_requested) || 0,
        notes: form.notes || null,
        updated_at: new Date().toISOString(),
      }).eq('id', editReq.id);
      if (error) { alert('خطأ: ' + error.message); return; }
      await logActivity(user?.id || null, user?.full_name || null, `تعديل طلب شراء ${editReq.request_number}`, 'purchasing');
    } else {
      const { error } = await supabase.from('purchase_requests').insert({
        request_number: generateDocNumber('PR'),
        request_date: form.request_date,
        item_id: form.item_id,
        quantity_requested: parseFloat(form.quantity_requested) || 0,
        status: 'pending',
        notes: form.notes || null,
        created_by: user?.id,
      });
      if (error) { alert('خطأ: ' + error.message); return; }
      await logActivity(user?.id || null, user?.full_name || null, `إنشاء طلب شراء`, 'purchasing');
    }
    setShowModal(false);
    setForm({ request_date: todayISO(), item_id: '', quantity_requested: '1', notes: '' });
    loadData();
  };

  const handleDelete = async (req: PurchaseRequest) => {
    if (!confirm(`حذف طلب الشراء ${req.request_number}؟`)) return;
    await supabase.from('purchase_requests').delete().eq('id', req.id);
    await logActivity(user?.id || null, user?.full_name || null, `حذف طلب شراء ${req.request_number}`, 'purchasing');
    loadData();
  };

  const markPurchased = async (req: PurchaseRequest) => {
    await supabase.from('purchase_requests').update({ status: 'purchased', quantity_purchased: req.quantity_requested }).eq('id', req.id);
    loadData();
  };

  const filtered = requests.filter((r) => {
    if (!search) return true;
    const s = search.toLowerCase();
    const item = items.find((i) => i.id === r.item_id);
    return r.request_number?.toLowerCase().includes(s) ||
           (item?.name || '').toLowerCase().includes(s) ||
           (r.notes || '').toLowerCase().includes(s);
  });

  if (loading) return <Spinner />;

  return (
    <div dir="rtl">
      <PageHeader title="طلبات الشراء" subtitle="طلبات الشراء من المخزن للمشتريات"
        actions={canEditModule('purchasing') && <Button onClick={openAdd}><Plus className="w-4 h-4" /> طلب شراء</Button>} />

      <Card className="p-4 mb-4 no-print">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم الطلب، الصنف، ملاحظات..."
            className="w-full pr-11 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={ClipboardList} title="لا توجد طلبات شراء" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">رقم الطلب</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">التاريخ</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الصنف</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الكمية</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الرصيد الحالي</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الحالة</th>
                  {(canEditModule('purchasing') || canDelete('purchasing')) && <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إجراءات</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map((req) => {
                  const item = items.find((i) => i.id === req.item_id);
                  return (
                    <tr key={req.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm font-medium text-slate-700">{req.request_number}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{formatDate(req.request_date)}</td>
                      <td className="px-4 py-3 text-sm text-slate-700">{item?.name || '-'}</td>
                      <td className="px-4 py-3 text-sm text-slate-700">{formatNumber(req.quantity_requested, 3)} {item?.unit}</td>
                      <td className="px-4 py-3 text-sm text-slate-700">{formatNumber(item?.current_stock || 0, 3)} {item?.unit}</td>
                      <td className="px-4 py-3"><Badge variant={statusColors[req.status] as any}>{statusLabels[req.status]}</Badge></td>
                      {(canEditModule('purchasing') || canDelete('purchasing')) && (
                        <td className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {canEditModule('purchasing') && req.status === 'pending' && (
                              <button onClick={() => markPurchased(req)} className="p-1.5 text-emerald-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg" title="تم الشراء">
                                <CheckCircle className="w-4 h-4" />
                              </button>
                            )}
                            {canEditModule('purchasing') && (
                              <button onClick={() => openEdit(req)} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg" title="تعديل">
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete('purchasing') && (
                              <button onClick={() => handleDelete(req)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="حذف">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editReq ? 'تعديل طلب شراء' : 'طلب شراء جديد'}>
        <div className="space-y-4">
          <Input label="التاريخ" type="date" value={form.request_date} onChange={(v) => setForm({ ...form, request_date: v })} required />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">الصنف <span className="text-red-500">*</span></label>
            <select value={form.item_id} onChange={(e) => setForm({ ...form, item_id: e.target.value })}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none">
              <option value="">اختر صنف...</option>
              {items.map((i) => <option key={i.id} value={i.id}>{i.name} (الرصيد: {i.current_stock} {i.unit})</option>)}
            </select>
          </div>
          <Input label="الكمية المطلوبة" type="number" value={form.quantity_requested} onChange={(v) => setForm({ ...form, quantity_requested: v })} required />
          <TextArea label="ملاحظات" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>إلغاء</Button>
            <Button onClick={handleSave}>{editReq ? 'حفظ التعديل' : 'إنشاء الطلب'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
