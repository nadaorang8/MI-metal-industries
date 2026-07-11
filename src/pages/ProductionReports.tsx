import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { PageHeader, Card, EmptyState, Spinner, Badge } from '../components/ui';
import { formatNumber, formatCurrency, formatDate } from '../lib/utils';
import type { ProductionOrder, Item } from '../types';
import { BarChart3, Factory, TrendingUp, Clock, CheckCircle, AlertCircle } from 'lucide-react';

export default function ProductionReports() {
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    const [ordRes, itemRes] = await Promise.all([
      supabase.from('production_orders').select('*').order('order_date', { ascending: false }).limit(200),
      supabase.from('items').select('id, name, code, unit').order('name'),
    ]);
    if (ordRes.data) setOrders(ordRes.data as ProductionOrder[]);
    if (itemRes.data) setItems(itemRes.data as Item[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // Stats
  const totalOrders = orders.length;
  const completedOrders = orders.filter((o) => o.status === 'completed');
  const pendingOrders = orders.filter((o) => o.status === 'pending');
  const inProgressOrders = orders.filter((o) => o.status === 'in_progress');
  const totalProduced = completedOrders.reduce((s, o) => s + o.quantity_produced, 0);
  const totalCost = completedOrders.reduce((s, o) => s + o.total_cost, 0);
  const avgUnitCost = totalProduced > 0 ? totalCost / totalProduced : 0;

  // By product
  const productStats = items
    .filter((i) => i.item_type === 'finished_good')
    .map((item) => {
      const itemOrders = orders.filter((o) => o.finished_good_id === item.id);
      const produced = itemOrders.filter((o) => o.status === 'completed').reduce((s, o) => s + o.quantity_produced, 0);
      const cost = itemOrders.filter((o) => o.status === 'completed').reduce((s, o) => s + o.total_cost, 0);
      return { item, orders: itemOrders.length, produced, cost, avgCost: produced > 0 ? cost / produced : 0 };
    })
    .filter((s) => s.orders > 0);

  if (loading) return <Spinner />;

  return (
    <div dir="rtl">
      <PageHeader title="تقارير الإنتاج" subtitle="تحليل أداء الإنتاج والأقسام والتكاليف" />

      {/* Stats cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-2">
            <Factory className="w-8 h-8 text-amber-600" />
            <span className="text-2xl font-bold text-slate-800">{totalOrders}</span>
          </div>
          <p className="text-sm text-slate-500">إجمالي الأوامر</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="w-8 h-8 text-emerald-600" />
            <span className="text-2xl font-bold text-slate-800">{completedOrders.length}</span>
          </div>
          <p className="text-sm text-slate-500">أوامر مكتملة</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between mb-2">
            <Clock className="w-8 h-8 text-blue-600" />
            <span className="text-2xl font-bold text-slate-800">{inProgressOrders.length}</span>
          </div>
          <p className="text-sm text-slate-500">قيد التنفيذ</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between mb-2">
            <AlertCircle className="w-8 h-8 text-amber-500" />
            <span className="text-2xl font-bold text-slate-800">{pendingOrders.length}</span>
          </div>
          <p className="text-sm text-slate-500">معلقة</p>
        </Card>
      </div>

      {/* Production summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-5 h-5 text-amber-600" />
            <h2 className="text-lg font-bold text-slate-800">ملخص الإنتاج</h2>
          </div>
          <div className="space-y-3">
            <div className="flex justify-between p-3 bg-slate-50 rounded-xl">
              <span className="text-sm text-slate-600">إجمالي الكمية المنتجة</span>
              <span className="text-sm font-bold text-slate-800">{formatNumber(totalProduced, 3)} قطعة</span>
            </div>
            <div className="flex justify-between p-3 bg-slate-50 rounded-xl">
              <span className="text-sm text-slate-600">إجمالي تكلفة الإنتاج</span>
              <span className="text-sm font-bold text-slate-800">{formatCurrency(totalCost)}</span>
            </div>
            <div className="flex justify-between p-3 bg-slate-50 rounded-xl">
              <span className="text-sm text-slate-600">متوسط تكلفة الوحدة</span>
              <span className="text-sm font-bold text-amber-700">{formatCurrency(avgUnitCost)}</span>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="w-5 h-5 text-amber-600" />
            <h2 className="text-lg font-bold text-slate-800">الإنتاج حسب المنتج</h2>
          </div>
          {productStats.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">لا توجد بيانات إنتاج</p>
          ) : (
            <div className="space-y-3">
              {productStats.map((s) => (
                <div key={s.item.id} className="p-3 bg-slate-50 rounded-xl">
                  <div className="flex justify-between mb-1">
                    <span className="text-sm font-medium text-slate-700">{s.item.name}</span>
                    <Badge variant="info">{s.orders} أمر</Badge>
                  </div>
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>الكمية: {formatNumber(s.produced, 3)}</span>
                    <span>متوسط التكلفة: {formatCurrency(s.avgCost)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Detailed orders table */}
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h2 className="text-lg font-bold text-slate-800">تفاصيل أوامر التشغيل</h2>
        </div>
        {orders.length === 0 ? (
          <EmptyState icon={Factory} title="لا توجد أوامر تشغيل" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">رقم الأمر</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">التاريخ</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">المنتج</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الكمية المطلوبة</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">المنجز (قطعة)</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">التكلفة</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">تكلفة الوحدة</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الحالة</th>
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
                    <td className="px-4 py-3 text-sm text-slate-700">{order.total_cost > 0 ? formatCurrency(order.total_cost) : '-'}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{order.unit_cost > 0 ? formatCurrency(order.unit_cost) : '-'}</td>
                    <td className="px-4 py-3">
                      <Badge variant={order.status === 'completed' ? 'success' : order.status === 'in_progress' ? 'info' : 'warning'}>
                        {order.status === 'completed' ? 'مكتمل' : order.status === 'in_progress' ? 'قيد التنفيذ' : 'معلق'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
