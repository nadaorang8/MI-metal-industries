import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Input, Select, TextArea, Modal, Badge, EmptyState, Spinner } from '../components/ui';
import { formatNumber, formatCurrency, logActivity } from '../lib/utils';
import type { Item, ItemCategory, ItemType, Account } from '../types';
import {
  Plus, Edit2, Trash2, Package, Search, AlertTriangle,
} from 'lucide-react';

const itemTypeLabels: Record<ItemType, string> = {
  raw_material: 'خامة',
  finished_good: 'منتج تام',
  semi_finished: 'نصف مصنع',
  supply: 'مستلزمات',
};

const itemTypeColors: Record<ItemType, string> = {
  raw_material: 'info',
  finished_good: 'success',
  semi_finished: 'warning',
  supply: 'default',
};

export default function Items() {
  const { user, canEdit } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<ItemCategory[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState<Item | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    name_en: '',
    item_type: 'raw_material' as ItemType,
    category_id: '',
    unit: 'قطعة',
    min_stock: '0',
    current_cost: '0',
    selling_price: '0',
    inventory_account_id: '',
    revenue_account_id: '',
    cost_account_id: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    const [itemsRes, catRes, accRes] = await Promise.all([
      supabase.from('items').select('*').order('name'),
      supabase.from('item_categories').select('*').order('name'),
      supabase.from('accounts').select('*').eq('is_active', true).eq('is_group', false).order('code'),
    ]);
    if (itemsRes.data) setItems(itemsRes.data as Item[]);
    if (catRes.data) setCategories(catRes.data as ItemCategory[]);
    if (accRes.data) setAccounts(accRes.data as Account[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = items.filter((item) => {
    const matchSearch = !search ||
      item.name.includes(search) ||
      (item.code || '').includes(search) ||
      (item.name_en || '').toLowerCase().includes(search.toLowerCase());
    const matchType = !filterType || item.item_type === filterType;
    return matchSearch && matchType;
  });

  const openAdd = () => {
    setEditItem(null);
    setForm({
      code: '', name: '', name_en: '', item_type: 'raw_material',
      category_id: '', unit: 'قطعة', min_stock: '0', current_cost: '0',
      selling_price: '0', inventory_account_id: '', revenue_account_id: '',
      cost_account_id: '', notes: '',
    });
    setShowModal(true);
  };

  const openEdit = (item: Item) => {
    setEditItem(item);
    setForm({
      code: item.code || '',
      name: item.name,
      name_en: item.name_en || '',
      item_type: item.item_type,
      category_id: item.category_id || '',
      unit: item.unit,
      min_stock: String(item.min_stock),
      current_cost: String(item.current_cost),
      selling_price: String(item.selling_price),
      inventory_account_id: item.inventory_account_id || '',
      revenue_account_id: item.revenue_account_id || '',
      cost_account_id: item.cost_account_id || '',
      notes: item.notes || '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name) return;

    const payload = {
      code: form.code || null,
      name: form.name,
      name_en: form.name_en || null,
      item_type: form.item_type,
      category_id: form.category_id || null,
      unit: form.unit,
      min_stock: parseFloat(form.min_stock) || 0,
      current_cost: parseFloat(form.current_cost) || 0,
      selling_price: parseFloat(form.selling_price) || 0,
      inventory_account_id: form.inventory_account_id || null,
      revenue_account_id: form.revenue_account_id || null,
      cost_account_id: form.cost_account_id || null,
      notes: form.notes || null,
      is_active: true,
      updated_at: new Date().toISOString(),
    };

    if (editItem) {
      const { error } = await supabase.from('items').update(payload).eq('id', editItem.id);
      if (error) { alert('خطأ: ' + error.message); return; }
    } else {
      const { error } = await supabase.from('items').insert(payload);
      if (error) { alert('خطأ: ' + error.message); return; }
    }

    await logActivity(user?.id || null, user?.full_name || null, `${editItem ? 'تعديل' : 'إضافة'} صنف: ${form.name}`, 'inventory');
    setShowModal(false);
    loadData();
  };

  const handleDelete = async (item: Item) => {
    if (!confirm(`حذف صنف "${item.name}"؟`)) return;
    const { error } = await supabase.from('items').delete().eq('id', item.id);
    if (error) { alert('لا يمكن حذف هذا الصنف لوجود حركات مرتبطة'); return; }
    loadData();
  };

  if (loading) return <Spinner />;

  return (
    <div dir="rtl">
      <PageHeader
        title="الأصناف"
        subtitle="إدارة الخامات والمنتجات والمستلزمات"
        actions={
          canEdit && (
            <Button onClick={openAdd}>
              <Plus className="w-4 h-4" />
              صنف جديد
            </Button>
          )
        }
      />

      <Card className="p-4 mb-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-48">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم أو الكود..."
              className="w-full pr-11 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
            />
          </div>
          <Select
            value={filterType}
            onChange={setFilterType}
            options={[
              { value: '', label: 'كل الأنواع' },
              { value: 'raw_material', label: 'خامات' },
              { value: 'finished_good', label: 'منتجات تامة' },
              { value: 'semi_finished', label: 'نصف مصنع' },
              { value: 'supply', label: 'مستلزمات' },
            ]}
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={Package} title="لا توجد أصناف" subtitle="ابدأ بإضافة صنف جديد" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الكود</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الاسم</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">النوع</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الوحدة</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الرصيد</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">حد الطلب</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">التكلفة</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">سعر البيع</th>
                  {canEdit && <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إجراءات</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map((item) => {
                  const isLow = item.current_stock < item.min_stock;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-sm font-medium text-slate-700">{item.code || '-'}</td>
                      <td className="px-4 py-3 text-sm text-slate-700">
                        <div className="flex items-center gap-2">
                          {item.name}
                          {isLow && <AlertTriangle className="w-4 h-4 text-red-500" />}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={itemTypeColors[item.item_type] as any}>{itemTypeLabels[item.item_type]}</Badge>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">{item.unit}</td>
                      <td className={`px-4 py-3 text-sm font-medium ${isLow ? 'text-red-600' : 'text-slate-700'}`}>
                        {formatNumber(item.current_stock, 3)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">{formatNumber(item.min_stock, 3)}</td>
                      <td className="px-4 py-3 text-sm text-slate-700">{formatCurrency(item.current_cost)}</td>
                      <td className="px-4 py-3 text-sm text-slate-700">{formatCurrency(item.selling_price)}</td>
                      {canEdit && (
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1">
                            <button onClick={() => openEdit(item)} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg">
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleDelete(item)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg">
                              <Trash2 className="w-4 h-4" />
                            </button>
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

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editItem ? 'تعديل صنف' : 'صنف جديد'} size="lg">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input label="الكود" value={form.code} onChange={(v) => setForm({ ...form, code: v })} placeholder="RM-001" />
            <Input label="الاسم بالإنجليزية" value={form.name_en} onChange={(v) => setForm({ ...form, name_en: v })} />
          </div>
          <Input label="اسم الصنف" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />

          <div className="grid grid-cols-2 gap-4">
            <Select
              label="نوع الصنف"
              value={form.item_type}
              onChange={(v) => setForm({ ...form, item_type: v as ItemType })}
              options={[
                { value: 'raw_material', label: 'خامة' },
                { value: 'finished_good', label: 'منتج تام' },
                { value: 'semi_finished', label: 'نصف مصنع' },
                { value: 'supply', label: 'مستلزمات' },
              ]}
              required
            />
            <Select
              label="التصنيف"
              value={form.category_id}
              onChange={(v) => setForm({ ...form, category_id: v })}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              placeholder="بدون تصنيف"
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <Input label="الوحدة" value={form.unit} onChange={(v) => setForm({ ...form, unit: v })} placeholder="متر/كجم/قطعة" />
            <Input label="حد الطلب" type="number" value={form.min_stock} onChange={(v) => setForm({ ...form, min_stock: v })} />
            <Input label="التكلفة الحالية" type="number" value={form.current_cost} onChange={(v) => setForm({ ...form, current_cost: v })} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input label="سعر البيع" type="number" value={form.selling_price} onChange={(v) => setForm({ ...form, selling_price: v })} />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <Select
              label="حساب المخزون"
              value={form.inventory_account_id}
              onChange={(v) => setForm({ ...form, inventory_account_id: v })}
              options={accounts.map((a) => ({ value: a.id, label: `${a.code} - ${a.name}` }))}
              placeholder="اختر..."
            />
            <Select
              label="حساب الإيراد"
              value={form.revenue_account_id}
              onChange={(v) => setForm({ ...form, revenue_account_id: v })}
              options={accounts.filter(a => a.account_type === 'revenue').map((a) => ({ value: a.id, label: `${a.code} - ${a.name}` }))}
              placeholder="اختر..."
            />
            <Select
              label="حساب التكلفة"
              value={form.cost_account_id}
              onChange={(v) => setForm({ ...form, cost_account_id: v })}
              options={accounts.filter(a => a.account_type === 'expense').map((a) => ({ value: a.id, label: `${a.code} - ${a.name}` }))}
              placeholder="اختر..."
            />
          </div>

          <TextArea label="ملاحظات" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>إلغاء</Button>
            <Button onClick={handleSave}>{editItem ? 'حفظ' : 'إضافة'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
