import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Input, Select, Modal, EmptyState, Spinner } from '../components/ui';
import { formatNumber, formatCurrency, logActivity } from '../lib/utils';
import type { Item, Bom, Department } from '../types';
import { Plus, Trash2, Wrench, Package, Layers } from 'lucide-react';

export default function BOM() {
  const { user, canEdit } = useAuth();
  const [finishedGoods, setFinishedGoods] = useState<Item[]>([]);
  const [rawMaterials, setRawMaterials] = useState<Item[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedFG, setSelectedFG] = useState('');
  const [bomItems, setBomItems] = useState<Bom[]>([]);
  const [itemNames, setItemNames] = useState<Record<string, Item>>({});
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [form, setForm] = useState({ component_id: '', quantity: '1', unit: 'قطعة', notes: '' });
  const [deptMappings, setDeptMappings] = useState<string[]>([]);
  const [selectedDepts, setSelectedDepts] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    const [fgRes, rmRes, deptRes] = await Promise.all([
      supabase.from('items').select('*').eq('item_type', 'finished_good').order('name'),
      supabase.from('items').select('*').in('item_type', ['raw_material', 'semi_finished']).order('name'),
      supabase.from('departments').select('*').eq('type', 'production').order('sort_order'),
    ]);
    if (fgRes.data) setFinishedGoods(fgRes.data as Item[]);
    if (rmRes.data) setRawMaterials(rmRes.data as Item[]);
    if (deptRes.data) setDepartments(deptRes.data as Department[]);

    // Build item name lookup
    const allItems = [...(fgRes.data || []), ...(rmRes.data || [])];
    const names: Record<string, Item> = {};
    allItems.forEach((item) => { names[item.id] = item; });
    setItemNames(names);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadBom = useCallback(async (fgId: string) => {
    const { data } = await supabase.from('bom').select('*').eq('finished_good_id', fgId);
    if (data) setBomItems(data as Bom[]);

    const { data: deptData } = await supabase
      .from('item_department_mapping')
      .select('department_id')
      .eq('item_id', fgId);
    if (deptData) {
      const deptIds = deptData.map((d: any) => d.department_id);
      setDeptMappings(deptIds);
      setSelectedDepts(deptIds);
    }
  }, []);

  useEffect(() => {
    if (selectedFG) loadBom(selectedFG);
  }, [selectedFG, loadBom]);

  const handleAddComponent = async () => {
    if (!form.component_id || !selectedFG) return;
    const { error } = await supabase.from('bom').insert({
      finished_good_id: selectedFG,
      component_id: form.component_id,
      quantity: parseFloat(form.quantity) || 1,
      unit: form.unit,
      notes: form.notes || null,
    });
    if (error) { alert('خطأ: ' + error.message); return; }
    await logActivity(user?.id || null, user?.full_name || null, `إضافة مكون لـ ${itemNames[selectedFG]?.name}`, 'inventory');
    setShowAddModal(false);
    setForm({ component_id: '', quantity: '1', unit: 'قطعة', notes: '' });
    loadBom(selectedFG);
  };

  const handleDeleteComponent = async (bomId: string) => {
    if (!confirm('حذف هذا المكون؟')) return;
    await supabase.from('bom').delete().eq('id', bomId);
    if (selectedFG) loadBom(selectedFG);
  };

  const handleSaveDepts = async () => {
    if (!selectedFG) return;
    // Delete existing mappings
    await supabase.from('item_department_mapping').delete().eq('item_id', selectedFG);
    // Insert new ones
    if (selectedDepts.length > 0) {
      const mappings = selectedDepts.map((deptId, i) => ({
        item_id: selectedFG,
        department_id: deptId,
        sort_order: i,
      }));
      await supabase.from('item_department_mapping').insert(mappings);
    }
    await logActivity(user?.id || null, user?.full_name || null, `تحديث مسار الإنتاج لـ ${itemNames[selectedFG]?.name}`, 'inventory');
    setShowDeptModal(false);
    loadBom(selectedFG);
  };

  const totalCost = bomItems.reduce((s, b) => {
    const item = itemNames[b.component_id];
    return s + (item ? b.quantity * item.current_cost : 0);
  }, 0);

  if (loading) return <Spinner />;

  return (
    <div dir="rtl">
      <PageHeader
        title="مكونات الإنتاج (BOM)"
        subtitle="تحديد الخامات الداخلة في كل منتج تام ومسار الأقسام"
      />

      <Card className="p-4 mb-4">
        <Select
          label="اختر المنتج التام"
          value={selectedFG}
          onChange={setSelectedFG}
          options={finishedGoods.map((fg) => ({ value: fg.id, label: `${fg.code || ''} - ${fg.name}` }))}
          placeholder="اختر منتج..."
        />
      </Card>

      {selectedFG && (
        <>
          <div className="flex items-center gap-2 mb-4">
            {canEdit && (
              <>
                <Button size="sm" onClick={() => setShowAddModal(true)}>
                  <Plus className="w-4 h-4" />
                  إضافة مكون
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setShowDeptModal(true)}>
                  <Layers className="w-4 h-4" />
                  مسار الأقسام
                </Button>
              </>
            )}
          </div>

          {/* BOM Components */}
          <Card className="p-5 mb-4">
            <div className="flex items-center gap-2 mb-4">
              <Wrench className="w-5 h-5 text-amber-600" />
              <h2 className="text-lg font-bold text-slate-800">مكونات المنتج</h2>
            </div>
            {bomItems.length === 0 ? (
              <EmptyState icon={Package} title="لا توجد مكونات" subtitle="أضف الخامات الداخلة في هذا المنتج" />
            ) : (
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-100">
                  <tr>
                    <th className="text-right px-4 py-2.5 text-xs font-semibold text-slate-600">الخامة</th>
                    <th className="text-right px-4 py-2.5 text-xs font-semibold text-slate-600">الكمية</th>
                    <th className="text-right px-4 py-2.5 text-xs font-semibold text-slate-600">الوحدة</th>
                    <th className="text-right px-4 py-2.5 text-xs font-semibold text-slate-600">تكلفة الوحدة</th>
                    <th className="text-right px-4 py-2.5 text-xs font-semibold text-slate-600">الإجمالي</th>
                    {canEdit && <th className="text-center px-4 py-2.5 text-xs font-semibold text-slate-600">حذف</th>}
                  </tr>
                </thead>
                <tbody>
                  {bomItems.map((bom) => {
                    const item = itemNames[bom.component_id];
                    const lineTotal = item ? bom.quantity * item.current_cost : 0;
                    return (
                      <tr key={bom.id} className="border-b border-slate-50">
                        <td className="px-4 py-2.5 text-sm text-slate-700">{item?.name || '-'}</td>
                        <td className="px-4 py-2.5 text-sm text-slate-600">{formatNumber(bom.quantity, 3)}</td>
                        <td className="px-4 py-2.5 text-sm text-slate-600">{bom.unit}</td>
                        <td className="px-4 py-2.5 text-sm text-slate-700">{formatCurrency(item?.current_cost || 0)}</td>
                        <td className="px-4 py-2.5 text-sm font-medium text-slate-700">{formatCurrency(lineTotal)}</td>
                        {canEdit && (
                          <td className="px-4 py-2.5 text-center">
                            <button onClick={() => handleDeleteComponent(bom.id)} className="text-red-400 hover:text-red-600">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50 border-t-2 border-slate-200">
                  <tr>
                    <td colSpan={4} className="px-4 py-2.5 text-sm font-bold text-slate-800">إجمالي تكلفة المكونات</td>
                    <td className="px-4 py-2.5 text-sm font-bold text-amber-700">{formatCurrency(totalCost)}</td>
                    {canEdit && <td></td>}
                  </tr>
                </tfoot>
              </table>
            )}
          </Card>

          {/* Department routing */}
          <Card className="p-5">
            <div className="flex items-center gap-2 mb-4">
              <Layers className="w-5 h-5 text-amber-600" />
              <h2 className="text-lg font-bold text-slate-800">مسار الأقسام</h2>
            </div>
            {deptMappings.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-4">لم يتم تحديد أقسام لهذا المنتج</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {deptMappings.map((deptId) => {
                  const dept = departments.find((d) => d.id === deptId);
                  return (
                    <span key={deptId} className="px-3 py-1.5 bg-amber-50 text-amber-700 rounded-lg text-sm font-medium border border-amber-100">
                      {dept?.name || deptId}
                    </span>
                  );
                })}
              </div>
            )}
          </Card>
        </>
      )}

      {/* Add Component Modal */}
      <Modal open={showAddModal} onClose={() => setShowAddModal(false)} title="إضافة مكون">
        <div className="space-y-4">
          <Select
            label="الخامة"
            value={form.component_id}
            onChange={(v) => setForm({ ...form, component_id: v })}
            options={rawMaterials.map((rm) => ({ value: rm.id, label: `${rm.code || ''} - ${rm.name}` }))}
            placeholder="اختر خامة..."
            required
          />
          <div className="grid grid-cols-2 gap-4">
            <Input label="الكمية" type="number" value={form.quantity} onChange={(v) => setForm({ ...form, quantity: v })} required />
            <Input label="الوحدة" value={form.unit} onChange={(v) => setForm({ ...form, unit: v })} />
          </div>
          <Input label="ملاحظات" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowAddModal(false)}>إلغاء</Button>
            <Button onClick={handleAddComponent}>إضافة</Button>
          </div>
        </div>
      </Modal>

      {/* Department Routing Modal */}
      <Modal open={showDeptModal} onClose={() => setShowDeptModal(false)} title="مسار الأقسام للمنتج">
        <div className="space-y-3">
          <p className="text-sm text-slate-500">حدد الأقسام التي يمر بها هذا المنتج أثناء التصنيع:</p>
          {departments.map((dept) => (
            <label key={dept.id} className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
              <input
                type="checkbox"
                checked={selectedDepts.includes(dept.id)}
                onChange={(e) => {
                  if (e.target.checked) setSelectedDepts([...selectedDepts, dept.id]);
                  else setSelectedDepts(selectedDepts.filter((id) => id !== dept.id));
                }}
                className="w-5 h-5 accent-amber-600"
              />
              <span className="text-sm font-medium text-slate-700">{dept.name}</span>
            </label>
          ))}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowDeptModal(false)}>إلغاء</Button>
            <Button onClick={handleSaveDepts}>حفظ</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
