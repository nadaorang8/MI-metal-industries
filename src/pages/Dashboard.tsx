import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Card } from '../components/ui';
import { formatCurrency, formatNumber, formatDate } from '../lib/utils';
import {
  TrendingUp, Package, ShoppingCart, Factory, Users,
  AlertTriangle, DollarSign, Boxes, FileText, Activity, Calendar,
} from 'lucide-react';

interface DashboardStats {
  totalSales: number;
  totalPurchases: number;
  totalProduction: number;
  activeProjects: number;
  totalEmployees: number;
  lowStockItems: number;
  pendingProductionOrders: number;
  recentActivities: ActivityItem[];
}

interface ActivityItem {
  id: string;
  user_name: string | null;
  action: string;
  module: string | null;
  created_at: string;
}

export default function Dashboard() {
  const { user, department, isOwnerOrAdmin } = useAuth();
  const [stats, setStats] = useState<DashboardStats>({
    totalSales: 0,
    totalPurchases: 0,
    totalProduction: 0,
    activeProjects: 0,
    totalEmployees: 0,
    lowStockItems: 0,
    pendingProductionOrders: 0,
    recentActivities: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      const [sales, purchases, production, projects, employees, lowStock, pendingOrders, activities] = await Promise.all([
        supabase.from('sales_invoices').select('total').eq('status', 'posted'),
        supabase.from('purchase_invoices').select('total').eq('status', 'posted'),
        supabase.from('production_orders').select('quantity_produced, quantity_ordered, status'),
        supabase.from('projects').select('id').eq('status', 'active'),
        supabase.from('employees').select('id').eq('status', 'active'),
        supabase.from('items').select('id, current_stock, min_stock').eq('item_type', 'raw_material'),
        supabase.from('production_orders').select('id').eq('status', 'pending'),
        supabase.from('activity_log').select('*').order('created_at', { ascending: false }).limit(10),
      ]);

      setStats({
        totalSales: (sales.data || []).reduce((s, r) => s + (r.total || 0), 0),
        totalPurchases: (purchases.data || []).reduce((s, r) => s + (r.total || 0), 0),
        totalProduction: (production.data || []).reduce((s, r) => s + (r.quantity_produced || 0), 0),
        activeProjects: projects.data?.length || 0,
        totalEmployees: employees.data?.length || 0,
        lowStockItems: (lowStock.data || []).filter((r: any) => r.current_stock < r.min_stock).length,
        pendingProductionOrders: pendingOrders.data?.length || 0,
        recentActivities: (activities.data || []) as ActivityItem[],
      });
    } catch (e) {
      console.error('Dashboard stats error:', e);
    } finally {
      setLoading(false);
    }
  };

  const statCards = [
    { label: 'إجمالي المبيعات', value: formatCurrency(stats.totalSales), icon: DollarSign, color: 'from-emerald-500 to-emerald-600' },
    { label: 'إجمالي المشتريات', value: formatCurrency(stats.totalPurchases), icon: ShoppingCart, color: 'from-blue-500 to-blue-600' },
    { label: 'الإنتاج المنجز', value: `${formatNumber(stats.totalProduction, 3)} قطعة`, icon: Factory, color: 'from-amber-500 to-amber-600' },
    { label: 'مشاريع نشطة', value: formatNumber(stats.activeProjects), icon: TrendingUp, color: 'from-purple-500 to-purple-600' },
    { label: 'عدد الموظفين', value: formatNumber(stats.totalEmployees), icon: Users, color: 'from-indigo-500 to-indigo-600' },
    { label: 'أصناف منخفضة', value: formatNumber(stats.lowStockItems), icon: AlertTriangle, color: 'from-red-500 to-red-600' },
    { label: 'أوامر تشغيل معلقة', value: formatNumber(stats.pendingProductionOrders), icon: Boxes, color: 'from-orange-500 to-orange-600' },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="w-8 h-8 border-4 border-amber-200 border-t-amber-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div dir="rtl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 font-heading">لوحة التحكم</h1>
          <p className="text-sm text-slate-500 mt-1">
            مرحباً {user?.full_name} {department && `· قسم ${department.name}`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-xl shadow-sm border border-slate-100">
            <Calendar className="w-5 h-5 text-amber-600" />
            <span className="text-sm font-medium text-slate-700 font-num">{formatDate(new Date())}</span>
          </div>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-6">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="p-5 hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-3">
                <div className={`w-12 h-12 bg-gradient-to-br ${stat.color} rounded-xl flex items-center justify-center`}>
                  <Icon className="w-6 h-6 text-white" />
                </div>
              </div>
              <p className="text-sm text-slate-500 mb-1">{stat.label}</p>
              <p className="text-xl font-bold text-slate-800">{stat.value}</p>
            </Card>
          );
        })}
      </div>

      {/* Recent activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="w-5 h-5 text-amber-600" />
            <h2 className="text-lg font-bold text-slate-800 font-heading">آخر النشاطات</h2>
          </div>
          {stats.recentActivities.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">لا يوجد نشاط حالياً</p>
          ) : (
            <div className="space-y-3">
              {stats.recentActivities.map((act) => (
                <div key={act.id} className="flex items-start gap-3 pb-3 border-b border-slate-50 last:border-0">
                  <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-slate-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-slate-700">{act.action}</p>
                    <p className="text-xs text-slate-400 font-num">
                      {act.user_name} · {act.module}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {isOwnerOrAdmin && (
          <Card className="p-5">
            <div className="flex items-center gap-2 mb-4">
              <Package className="w-5 h-5 text-amber-600" />
              <h2 className="text-lg font-bold text-slate-800 font-heading">حالة المخزون</h2>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                <span className="text-sm text-slate-600">أصناف منخفضة المخزون</span>
                <span className={`text-lg font-bold font-num ${stats.lowStockItems > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                  {formatNumber(stats.lowStockItems)}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                <span className="text-sm text-slate-600">أوامر تشغيل معلقة</span>
                <span className={`text-lg font-bold font-num ${stats.pendingProductionOrders > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                  {formatNumber(stats.pendingProductionOrders)}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                <span className="text-sm text-slate-600">مشاريع نشطة</span>
                <span className="text-lg font-bold font-num text-blue-600">{formatNumber(stats.activeProjects)}</span>
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
