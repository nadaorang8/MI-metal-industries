import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Input, Select, TextArea, Modal, Badge, EmptyState, Spinner } from '../components/ui';
import { formatNumber, formatCurrency, formatDate, todayISO, generateDocNumber, logActivity } from '../lib/utils';
import type { Item, ProductionOrder, ProductionOrderItem, ProductionOrderRouting, Department, Project, ProjectRequirement, Bom } from '../types';
import { Plus, Eye, Factory, Play, CheckCircle, Trash2 } from 'lucide-react';

const statusLabels: Record<string, string> = {
  pending: 'معلق',
  in_progress: 'قيد التنفيذ',
  completed: 'مكتمل',
  cancelled: 'ملغي',
};

const statusColors: Record<string, string> = {
  pending: 'warning',
  in_progress: 'info',
  completed: 'success',
  cancelled: 'danger',
};

export default function ProductionOrders() {
  const { user, canEdit, canEditModule, canDelete } = useAuth();
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [requirements, setRequirements] = useState<ProjectRequirement[]>([]);
  const [bomMap, setBomMap] = useState<Record<string, Bom[]>>({});
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [viewOrder, setViewOrder] = useState<ProductionOrder | null>(null);
  const [viewItems, setViewItems] = useState<ProductionOrderItem[]>([]);
  const [viewRouting, setViewRouting] = useState<ProductionOrderRouting[]>([]);
  const [form, setForm] = useState({
    order_date: todayISO(),
    finished_good_id: '',
    project_id: '',
    project_requirement_id: '',
    quantity_ordered: '1',
    notes: '',
  });

  const loadData = useCallback(async () => {
    const [ordRes, itemRes, deptRes, projRes, reqRes] = await Promise.all([
      supabase.from('production_orders').select('*').order('order_date', { ascending: false }).limit(100),
      supabase.from('items').select('*').order('name'),
      supabase.from('departments').select('*').eq('type', 'production').order('sort_order'),
      supabase.from('projects').select('*').eq('status', 'active').order('name'),
      supabase.from('project_requirements').select('*').eq('status', 'pending').order('created_at'),
    ]);
    if (ordRes.data) setOrders(ordRes.data as ProductionOrder[]);
    if (itemRes.data) setItems(itemRes.data as Item[]);
    if (deptRes.data) setDepartments(deptRes.data as Department[]);
    if (projRes.data) setProjects(projRes.data as Project[]);
    if (reqRes.data) setRequirements(reqRes.data as ProjectRequirement[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const finishedGoods = items.filter((i) => i.item_type === 'finished_good' || i.item_type === 'semi_finished');

  const loadBom = useCallback(async (fgId: string) => {
    if (bomMap[fgId]) return;
    const { data } = await supabase.from('bom').select('*').eq('finished_good_id', fgId);
    if (data) setBomMap({ ...bomMap, [fgId]: data as Bom[] });
  }, [bomMap]);

  const handleSave = async () => {
    if (!form.finished_good_id || !form.quantity_ordered) return;

    const orderNumber = generateDocNumber('WO');
    const qty = parseFloat(form.quantity_ordered) || 0;

    const { data: orderData, error: orderError } = await supabase
      .from('production_orders')
      .insert({
        order_number: orderNumber,
        order_date: form.order_date,
        finished_good_id: form.finished_good_id,
        project_id: form.project_id || null,
        project_requirement_id: form.project_requirement_id || null,
        quantity_ordered: qty,
        status: 'pending',
        notes: form.notes || null,
        created_by: user?.id,
      }).select().single();

    if (orderError || !orderData) { alert('خطأ: ' + orderError?.message); return; }

    // Load BOM and create production_order_items
    await loadBom(form.finished_good_id);
    const bom = bomMap[form.finished_good_id] || [];
    if (bom.length > 0) {
      const orderItems = bom.map((b) => {
        const component = items.find((i) => i.id === b.component_id);
        return {
          production_order_id: orderData.id,
          item_id: b.component_id,
          quantity_required: b.quantity * qty,
          quantity_consumed: 0,
          unit_cost: component?.current_cost || 0,
          total_cost: 0,
        };
      });
      await supabase.from('production_order_items').insert(orderItems);
    }

    // Load department routing for this item
    const { data: deptMappings } = await supabase
      .from('item_department_mapping')
      .select('department_id, sort_order')
      .eq('item_id', form.finished_good_id)
      .order('sort_order');

    if (deptMappings && deptMappings.length > 0) {
      const routing = deptMappings.map((m: any) => ({
        production_order_id: orderData.id,
        department_id: m.department_id,
        sort_order: m.sort_order,
        status: 'pending',
      }));
      await supabase.from('production_order_routing').insert(routing);
    }

    await logActivity(user?.id || null, user?.full_name || null, `إنشاء أمر تشغيل ${orderNumber}`, 'production');
    setShowModal(false);
    setForm({ order_date: todayISO(), finished_good_id: '', project_id: '', project_requirement_id: '', quantity_ordered: '1', notes: '' });
    loadData();
  };

  const handleDelete = async (order: ProductionOrder) => {
    if (!confirm(`حذف أمر التشغيل ${order.order_number}؟`)) return;
    await supabase.from('production_order_items').delete().eq('production_order_id', order.id);
    await supabase.from('production_order_routing').delete().eq('production_order_id', order.id);
    await supabase.from('production_orders').delete().eq('id', order.id);
    await logActivity(user?.id || null, user?.full_name || null, `حذف أمر تشغيل ${order.order_number}`, 'production');
    loadData();
  };

  const viewDetails = async (order: ProductionOrder) => {
    setViewOrder(order);
    const [itemsRes, routingRes] = await Promise.all([
      supabase.from('production_order_items').select('*').eq('production_order_id', order.id),
      supabase.from('production_order_routing').select('*').eq('production_order_id', order.id).order('sort_order'),
    ]);
    if (itemsRes.data) setViewItems(itemsRes.data as ProductionOrderItem[]);
    if (routingRes.data) setViewRouting(routingRes.data as ProductionOrderRouting[]);
  };

  const updateOrderStatus = async (order: ProductionOrder, status: string) => {
    const updates: any = { status };
    if (status === 'completed') {
      updates.quantity_produced = order.quantity_ordered;
      // Calculate costs
      const totalMaterialCost = viewItems.reduce((s, i) => s + (i.quantity_consumed * i.unit_cost), 0);
      updates.total_material_cost = totalMaterialCost;
      updates.total_cost = totalMaterialCost;
      updates.unit_cost = order.quantity_ordered > 0 ? totalMaterialCost / order.quantity_ordered : 0;

      // Update finished good stock
      const fg = items.find((i) => i.id === order.finished_good_id);
      if (fg) {
        await supabase.from('stock_movements').insert({
          item_id: order.finished_good_id,
          movement_type: 'production_in',
          quantity: order.quantity_ordered,
          unit_cost: updates.unit_cost,
          total_cost: totalMaterialCost,
          source: 'production',
          reference_id: order.id,
          reference_number: order.order_number,
          date: new Date().toISOString(),
          notes: `إنتاج - أمر تشغيل ${order.order_number}`,
        });
        await supabase.from('items').update({
          current_stock: fg.current_stock + order.quantity_ordered,
          current_cost: updates.unit_cost,
          updated_at: new Date().toISOString(),
        }).eq('id', order.finished_good_id);
      }

      // Consume raw materials from stock
      for (const item of viewItems) {
        const rm = items.find((i) => i.id === item.item_id);
        if (rm && item.quantity_required > 0) {
          await supabase.from('stock_movements').insert({
            item_id: item.item_id,
            movement_type: 'production_out',
            quantity: -item.quantity_required,
            unit_cost: item.unit_cost,
            total_cost: item.quantity_required * item.unit_cost,
            source: 'production',
            reference_id: order.id,
            reference_number: order.order_number,
            date: new Date().toISOString(),
            notes: `استهلاك - أمر تشغيل ${order.order_number}`,
          });
          await supabase.from('items').update({
            current_stock: rm.current_stock - item.quantity_required,
            updated_at: new Date().toISOString(),
          }).eq('id', item.item_id);

          // Update consumed quantity
          await supabase.from('production_order_items').update({
            quantity_consumed: item.quantity_required,
            total_cost: item.quantity_required * item.unit_cost,
          }).eq('id', item.id);
        }
      }

      // Update project requirement if linked
      if (order.project_requirement_id) {
        const req = requirements.find((r) => r.id === order.project_requirement_id);
        if (req) {
          await supabase.from('project_requirements').update({
            quantity_produced: req.quantity_produced + order.quantity_ordered,
            status: req.quantity_produced + order.quantity_ordered >= req.quantity_needed ? 'completed' : 'in_progress',
          }).eq('id', req.id);
        }
      }
    }

    await supabase.from('production_orders').update(updates).eq('id', order.id);
    await logActivity(user?.id || null, user?.full_name || null, `تحديث أمر تشغيل ${order.order_number} إلى ${status}`, 'production');
    setViewOrder(null);
    loadData();
  };

  const updateRoutingStatus = async (routingId: string, status: string) => {
    const updates: any = { status };
    if (status === 'in_progress') updates.started_at = new Date().toISOString();
    if (status === 'completed') updates.completed_at = new Date().toISOString();
    await supabase.from('production_order_routing').update(updates).eq('id', routingId);
    if (viewOrder) viewDetails(viewOrder);
  };

  if (loading) return <Spinner />;

  return (
    <div dir="rtl">
      <PageHeader
        title="أوامر التشغيل"
        subtitle="إدارة أوامر الإنتاج - مرتبطة بالـ BOM والأقسام والمشاريع"
        actions={canEditModule('production') && <Button onClick={() => setShowModal(true)}><Plus className="w-4 h-4" /> أمر تشغيل</Button>}
      />

      <Card className="overflow-hidden">
        {orders.length === 0 ? (
          <EmptyState icon={Factory} title="لا توجد أوامر تشغيل" subtitle="ابدأ بإنشاء أمر تشغيل جديد" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">رقم الأمر</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">التاريخ</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">المنتج</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الكمية</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">المنتج</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الحالة</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-medium text-slate-700">{order.order_number}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{formatDate(order.order_date)}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{items.find((i) => i.id === order.finished_good_id)?.name || '-'}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{formatNumber(order.quantity_ordered, 3)}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{formatNumber(order.quantity_produced, 3)}</td>
                    <td className="px-4 py-3"><Badge variant={statusColors[order.status] as any}>{statusLabels[order.status]}</Badge></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => viewDetails(order)} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg"><Eye className="w-4 h-4" /></button>
                        {canEditModule('production') && order.status === 'pending' && (
                          <button onClick={() => updateOrderStatus(order, 'in_progress')} className="p-1.5 text-blue-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg" title="بدء التنفيذ"><Play className="w-4 h-4" /></button>
                        )}
                        {canEditModule('production') && order.status === 'in_progress' && (
                          <button onClick={() => updateOrderStatus(order, 'completed')} className="p-1.5 text-emerald-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg" title="إكمال"><CheckCircle className="w-4 h-4" /></button>
                        )}
                        {canDelete('production') && (
                          <button onClick={() => handleDelete(order)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="حذف"><Trash2 className="w-4 h-4" /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add Modal */}
      <Modal open={showModal} onClose={() => setShowModal(false)} title="أمر تشغيل جديد" size="lg">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input label="التاريخ" type="date" value={form.order_date} onChange={(v) => setForm({ ...form, order_date: v })} required />
            <Input label="الكمية المطلوبة" type="number" value={form.quantity_ordered} onChange={(v) => setForm({ ...form, quantity_ordered: v })} required />
          </div>
          <Select label="المنتج" value={form.finished_good_id} onChange={(v) => { setForm({ ...form, finished_good_id: v }); loadBom(v); }}
            options={finishedGoods.map((fg) => ({ value: fg.id, label: `${fg.code || ''} - ${fg.name}` }))} placeholder="اختر منتج..." required />
          <Select label="المشروع (اختياري)" value={form.project_id} onChange={(v) => setForm({ ...form, project_id: v })}
            options={projects.map((p) => ({ value: p.id, label: p.name }))} placeholder="بدون مشروع" />
          {form.project_id && (
            <Select label="احتياج المشروع" value={form.project_requirement_id} onChange={(v) => setForm({ ...form, project_requirement_id: v })}
              options={requirements.filter((r) => r.project_id === form.project_id).map((r) => ({ value: r.id, label: `${items.find((i) => i.id === r.item_id)?.name} - ${r.quantity_needed}` }))} placeholder="بدون احتياج محدد" />
          )}
          <TextArea label="ملاحظات" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} />

          {/* BOM Preview */}
          {form.finished_good_id && bomMap[form.finished_good_id] && (
            <Card className="p-4 bg-slate-50">
              <p className="text-sm font-semibold text-slate-700 mb-2">مكونات الإنتاج (BOM):</p>
              <div className="space-y-1">
                {bomMap[form.finished_good_id].map((b) => {
                  const item = items.find((i) => i.id === b.component_id);
                  return (
                    <div key={b.id} className="flex justify-between text-sm text-slate-600">
                      <span>{item?.name}</span>
                      <span>{formatNumber(b.quantity * (parseFloat(form.quantity_ordered) || 0), 3)} {b.unit}</span>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>إلغاء</Button>
            <Button onClick={handleSave}>إنشاء الأمر</Button>
          </div>
        </div>
      </Modal>

      {/* View Modal */}
      <Modal open={!!viewOrder} onClose={() => setViewOrder(null)} title={`أمر تشغيل ${viewOrder?.order_number || ''}`} size="lg">
        {viewOrder && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><span className="text-slate-500">التاريخ: </span><span className="font-medium text-slate-700">{formatDate(viewOrder.order_date)}</span></div>
              <div><span className="text-slate-500">المنتج: </span><span className="font-medium text-slate-700">{items.find((i) => i.id === viewOrder.finished_good_id)?.name}</span></div>
              <div><span className="text-slate-500">الكمية المطلوبة: </span><span className="font-medium text-slate-700">{formatNumber(viewOrder.quantity_ordered, 3)}</span></div>
              <div><span className="text-slate-500">الكمية المنتجة: </span><span className="font-medium text-slate-700">{formatNumber(viewOrder.quantity_produced, 3)}</span></div>
              <div><span className="text-slate-500">الحالة: </span><Badge variant={statusColors[viewOrder.status] as any}>{statusLabels[viewOrder.status]}</Badge></div>
              {viewOrder.total_cost > 0 && <div><span className="text-slate-500">التكلفة الإجمالية: </span><span className="font-medium text-slate-700">{formatCurrency(viewOrder.total_cost)}</span></div>}
              {viewOrder.unit_cost > 0 && <div><span className="text-slate-500">تكلفة الوحدة: </span><span className="font-medium text-slate-700">{formatCurrency(viewOrder.unit_cost)}</span></div>}
            </div>

            {/* Materials */}
            <div>
              <h3 className="text-sm font-bold text-slate-700 mb-2">الخامات المستهلكة</h3>
              <table className="w-full border border-slate-200 rounded-xl overflow-hidden">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600">الخامة</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600">الكمية المطلوبة</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600">التكلفة</th>
                  </tr>
                </thead>
                <tbody>
                  {viewItems.map((item) => {
                    const it = items.find((i) => i.id === item.item_id);
                    return (
                      <tr key={item.id} className="border-t border-slate-50">
                        <td className="px-3 py-2 text-sm text-slate-700">{it?.name}</td>
                        <td className="px-3 py-2 text-sm text-slate-600">{formatNumber(item.quantity_required, 3)} {it?.unit}</td>
                        <td className="px-3 py-2 text-sm text-slate-700">{formatCurrency(item.quantity_required * item.unit_cost)}</td>
                      </tr>
                    );
                  })}
                  {viewItems.length === 0 && <tr><td colSpan={3} className="text-center py-4 text-sm text-slate-400">لا توجد خامات محددة</td></tr>}
                </tbody>
              </table>
            </div>

            {/* Department Routing */}
            <div>
              <h3 className="text-sm font-bold text-slate-700 mb-2">مسار الأقسام</h3>
              <div className="space-y-2">
                {viewRouting.map((r) => {
                  const dept = departments.find((d) => d.id === r.department_id);
                  return (
                    <div key={r.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-medium text-slate-700">{r.sort_order + 1}. {dept?.name}</span>
                        <Badge variant={r.status === 'completed' ? 'success' : r.status === 'in_progress' ? 'info' : 'warning'}>
                          {r.status === 'completed' ? 'مكتمل' : r.status === 'in_progress' ? 'قيد التنفيذ' : 'معلق'}
                        </Badge>
                      </div>
                      {canEditModule('production') && r.status === 'pending' && (
                        <Button size="sm" variant="secondary" onClick={() => updateRoutingStatus(r.id, 'in_progress')}>
                          <Play className="w-3 h-3" /> بدء
                        </Button>
                      )}
                      {canEditModule('production') && r.status === 'in_progress' && (
                        <Button size="sm" variant="success" onClick={() => updateRoutingStatus(r.id, 'completed')}>
                          <CheckCircle className="w-3 h-3" /> إكمال
                        </Button>
                      )}
                    </div>
                  );
                })}
                {viewRouting.length === 0 && <p className="text-sm text-slate-400 text-center py-4">لم يتم تحديد أقسام لهذا المنتج</p>}
              </div>
            </div>

            {/* Action buttons */}
            {canEditModule('production') && (
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                {viewOrder.status === 'pending' && <Button onClick={() => updateOrderStatus(viewOrder, 'in_progress')}><Play className="w-4 h-4" /> بدء التنفيذ</Button>}
                {viewOrder.status === 'in_progress' && <Button variant="success" onClick={() => updateOrderStatus(viewOrder, 'completed')}><CheckCircle className="w-4 h-4" /> إكمال الإنتاج</Button>}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
