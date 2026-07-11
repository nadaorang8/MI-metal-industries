import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Select, Input, Modal, EmptyState, Spinner, Badge } from '../components/ui';
import { formatNumber, formatCurrency, formatDate, logActivity } from '../lib/utils';
import type { Item, StockMovement, Warehouse } from '../types';
import { Boxes, Search, Plus, Trash2, Edit2 } from 'lucide-react';

const movementTypeLabels: Record<string, string> = {
  'in': 'وارد', 'out': 'منصرف', 'transfer': 'تحويل', 'adjustment': 'تسوية',
  'production_in': 'إنتاج وارد', 'production_out': 'استهلاك إنتاج', 'sale': 'بيع', 'purchase': 'شراء',
};
const movementTypeColors: Record<string, string> = {
  'in': 'success', 'out': 'danger', 'transfer': 'info', 'adjustment': 'warning',
  'production_in': 'success', 'production_out': 'danger', 'sale': 'danger', 'purchase': 'success',
};

export default function StockMovements() {
  const { user, canEditModule, canDelete } = useAuth();
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterItem, setFilterItem] = useState('');
  const [filterType, setFilterType] = useState('');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editMovement, setEditMovement] = useState<StockMovement | null>(null);
  const [form, setForm] = useState({ item_id: '', movement_type: 'in', quantity: '1', unit_cost: '0', warehouse_id: '', notes: '', date: new Date().toISOString().slice(0, 10) });

  const loadData = useCallback(async () => {
    const [movRes, itemRes, whRes] = await Promise.all([
      supabase.from('stock_movements').select('*').order('date', { ascending: false }).limit(200),
      supabase.from('items').select('id, name, code, unit, current_stock, current_cost').order('name'),
      supabase.from('warehouses').select('*').order('name'),
    ]);
    if (movRes.data) setMovements(movRes.data as StockMovement[]);
    if (itemRes.data) setItems(itemRes.data as Item[]);
    if (whRes.data) setWarehouses(whRes.data as Warehouse[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const itemName = (id: string) => items.find((i) => i.id === id);
  const whName = (id: string | null) => warehouses.find((w) => w.id === id)?.name || '-';

  const filtered = movements.filter((m) => {
    if (filterItem && m.item_id !== filterItem) return false;
    if (filterType && m.movement_type !== filterType) return false;
    if (search) {
      const item = itemName(m.item_id);
      if (!item?.name.includes(search) && !(m.reference_number || '').includes(search) && !(m.notes || '').includes(search)) return false;
    }
    return true;
  });

  const openAdd = () => {
    setEditMovement(null);
    setForm({ item_id: '', movement_type: 'in', quantity: '1', unit_cost: '0', warehouse_id: '', notes: '', date: new Date().toISOString().slice(0, 10) });
    setShowModal(true);
  };

  const openEdit = (m: StockMovement) => {
    setEditMovement(m);
    setForm({
      item_id: m.item_id, movement_type: m.movement_type,
      quantity: String(Math.abs(m.quantity)), unit_cost: String(m.unit_cost || 0),
      warehouse_id: m.warehouse_id || '', notes: m.notes || '',
      date: (m.date || '').slice(0, 10),
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.item_id) { alert('اختر صنف'); return; }
    const qty = parseFloat(form.quantity) || 0;
    const unitCost = parseFloat(form.unit_cost) || 0;
    const signedQty = (form.movement_type === 'out' || form.movement_type === 'sale' || form.movement_type === 'production_out') ? -qty : qty;

    if (editMovement) {
      const { error } = await supabase.from('stock_movements').update({
        item_id: form.item_id, movement_type: form.movement_type,
        quantity: signedQty, unit_cost: unitCost, total_cost: qty * unitCost,
        warehouse_id: form.warehouse_id || null, notes: form.notes || null,
        date: form.date,
      }).eq('id', editMovement.id);
      if (error) { alert('خطأ: ' + error.message); return; }
      await logActivity(user?.id || null, user?.full_name || null, `تعديل حركة مخزون`, 'inventory');
    } else {
      const { error } = await supabase.from('stock_movements').insert({
        item_id: form.item_id, movement_type: form.movement_type,
        quantity: signedQty, unit_cost: unitCost, total_cost: qty * unitCost,
        warehouse_id: form.warehouse_id || null, notes: form.notes || null,
        date: form.date, source: 'manual',
      });
      if (error) { alert('خطأ: ' + error.message); return; }
      const item = items.find((i) => i.id === form.item_id);
      if (item) {
        await supabase.from('items').update({
          current_stock: item.current_stock + signedQty,
          updated_at: new Date().toISOString(),
        }).eq('id', item.id);
      }
      await logActivity(user?.id || null, user?.full_name || null, `إنشاء حركة مخزون`, 'inventory');
    }
    setShowModal(false);
    loadData();
  };

  const handleDelete = async (m: StockMovement) => {
    if (!confirm('حذف هذه الحركة؟')) return;
    await supabase.from('stock_movements').delete().eq('id', m.id);
    await logActivity(user?.id || null, user?.full_name || null, `حذف حركة مخزون`, 'inventory');
    loadData();
  };

  if (loading) return <Spinner />;

  return (
    <div dir="rtl">
      <PageHeader title="حركة المخزون" subtitle="تتبع جميع حركات الوارد والمنصرف"
        actions={canEditModule('inventory') && <Button onClick={openAdd}><Plus className="w-4 h-4" /> حركة جديدة</Button>} />

      <Card className="p-4 mb-4 no-print">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-48">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="بحث..."
              className="w-full pr-11 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none" />
          </div>
          <Select value={filterItem} onChange={setFilterItem}
            options={[{ value: '', label: 'كل الأصناف' }, ...items.map((i) => ({ value: i.id, label: i.name }))]} />
          <Select value={filterType} onChange={setFilterType}
            options={[{ value: '', label: 'كل الحركات' }, ...Object.entries(movementTypeLabels).map(([v, l]) => ({ value: v, label: l }))]} />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={Boxes} title="لا توجد حركات" subtitle="لم يتم تسجيل حركة مخزون بعد" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">التاريخ</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الصنف</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">النوع</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الكمية</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">التكلفة</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">المخزن</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">المرجع</th>
                  {(canEditModule('inventory') || canDelete('inventory')) && <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إجراءات</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map((m) => {
                  const item = itemName(m.item_id);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-sm text-slate-600">{formatDate(m.date)}</td>
                      <td className="px-4 py-3 text-sm font-medium text-slate-700">{item?.name || '-'}</td>
                      <td className="px-4 py-3"><Badge variant={movementTypeColors[m.movement_type] as any}>{movementTypeLabels[m.movement_type] || m.movement_type}</Badge></td>
                      <td className="px-4 py-3 text-sm text-slate-700">{formatNumber(Math.abs(m.quantity), 3)} {item?.unit}</td>
                      <td className="px-4 py-3 text-sm text-slate-700">{formatCurrency(m.total_cost)}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{whName(m.warehouse_id)}</td>
                      <td className="px-4 py-3 text-sm text-slate-500">{m.reference_number || '-'}</td>
                      {(canEditModule('inventory') || canDelete('inventory')) && (
                        <td className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {canEditModule('inventory') && <button onClick={() => openEdit(m)} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg" title="تعديل"><Edit2 className="w-4 h-4" /></button>}
                            {canDelete('inventory') && <button onClick={() => handleDelete(m)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="حذف"><Trash2 className="w-4 h-4" /></button>}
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

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editMovement ? 'تعديل حركة مخزون' : 'حركة مخزون جديدة'}>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">الصنف</label>
            <select value={form.item_id} onChange={(e) => setForm({ ...form, item_id: e.target.value })}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none">
              <option value="">اختر صنف...</option>
              {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.current_stock} {i.unit})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Select label="نوع الحركة" value={form.movement_type} onChange={(v) => setForm({ ...form, movement_type: v })}
              options={Object.entries(movementTypeLabels).map(([v, l]) => ({ value: v, label: l }))} />
            <Input label="الكمية" type="number" value={form.quantity} onChange={(v) => setForm({ ...form, quantity: v })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input label="تكلفة الوحدة" type="number" value={form.unit_cost} onChange={(v) => setForm({ ...form, unit_cost: v })} />
            <Select label="المخزن" value={form.warehouse_id} onChange={(v) => setForm({ ...form, warehouse_id: v })}
              options={[{ value: '', label: 'بدون' }, ...warehouses.map((w) => ({ value: w.id, label: w.name }))]} />
          </div>
          <Input label="التاريخ" type="date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} />
          <Input label="ملاحظات" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>إلغاء</Button>
            <Button onClick={handleSave}>{editMovement ? 'حفظ' : 'إنشاء'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
