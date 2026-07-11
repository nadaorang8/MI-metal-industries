import { useState, ReactNode } from 'react';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import {
  LayoutDashboard, FileText, Package, ShoppingCart, Truck,
  Factory, Users, Settings, LogOut, Menu, X, Building2,
  Wallet, BookOpen, Boxes, ClipboardList, Wrench, Calendar,
} from 'lucide-react';

interface NavItem {
  id: string;
  label: string;
  icon: typeof LayoutDashboard;
  module: string;
  ownerOnly?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    title: 'الرئيسية',
    items: [
      { id: 'dashboard', label: 'لوحة التحكم', icon: LayoutDashboard, module: 'dashboard' },
    ],
  },
  {
    title: 'الحسابات',
    items: [
      { id: 'chart-of-accounts', label: 'شجرة الحسابات', icon: BookOpen, module: 'accounts' },
      { id: 'journal', label: 'القيود اليومية', icon: FileText, module: 'accounts' },
      { id: 'statements', label: 'القوائم المالية', icon: Wallet, module: 'accounts' },
      { id: 'account-statement', label: 'كشوف الحسابات', icon: ClipboardList, module: 'accounts' },
    ],
  },
  {
    title: 'المخزون',
    items: [
      { id: 'items', label: 'الأصناف', icon: Package, module: 'inventory' },
      { id: 'stock', label: 'حركة المخزون', icon: Boxes, module: 'inventory' },
      { id: 'bom', label: 'مكونات الإنتاج', icon: Wrench, module: 'inventory' },
    ],
  },
  {
    title: 'المشتريات',
    items: [
      { id: 'suppliers', label: 'الموردون', icon: Truck, module: 'purchasing' },
      { id: 'purchase-invoices', label: 'فواتير الشراء', icon: ShoppingCart, module: 'purchasing' },
      { id: 'purchase-requests', label: 'طلبات الشراء', icon: ClipboardList, module: 'purchasing' },
    ],
  },
  {
    title: 'المبيعات',
    items: [
      { id: 'customers', label: 'العملاء', icon: Users, module: 'sales' },
      { id: 'sales-invoices', label: 'فواتير البيع', icon: FileText, module: 'sales' },
      { id: 'projects', label: 'المشاريع', icon: Building2, module: 'sales' },
    ],
  },
  {
    title: 'الإنتاج',
    items: [
      { id: 'production-orders', label: 'أوامر التشغيل', icon: Factory, module: 'production' },
      { id: 'production-reports', label: 'تقارير الإنتاج', icon: ClipboardList, module: 'production' },
    ],
  },
  {
    title: 'شئون الموظفين',
    items: [
      { id: 'employees', label: 'الموظفون', icon: Users, module: 'hr' },
      { id: 'payroll', label: 'المرتبات', icon: Wallet, module: 'hr' },
      { id: 'calendar', label: 'التقويم', icon: Calendar, module: 'calendar' },
    ],
  },
  {
    title: 'الإعدادات',
    items: [
      { id: 'settings', label: 'الإعدادات', icon: Settings, module: 'settings', ownerOnly: true },
    ],
  },
];

export default function Layout({ currentPage, onNavigate, children }: { currentPage: string; onNavigate: (page: string) => void; children: ReactNode }) {
  const { user, department, logout, isOwner, isOwnerOrAdmin } = useAuth();
  const { branding } = useBranding();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const brandColor = branding.brand_color;

  const canAccess = (item: NavItem): boolean => {
    if (item.ownerOnly) return isOwner;
    if (isOwnerOrAdmin) return true;
    const deptType = department?.type;
    const deptName = department?.name;
    if (item.module === 'dashboard') return true;
    if (item.module === 'calendar') return true;
    if (deptName === 'الحسابات' && item.module === 'accounts') return true;
    if (deptName === 'المخازن' && item.module === 'inventory') return true;
    if (deptName === 'المخازن' && item.module === 'purchasing') return true;
    if (deptName === 'المشتريات' && item.module === 'purchasing') return true;
    if (deptName === 'المبيعات' && item.module === 'sales') return true;
    if (deptName === 'شئون الموظفين' && item.module === 'hr') return true;
    if (deptType === 'production' && item.module === 'production') return true;
    if (deptType === 'production' && item.module === 'inventory') return true;
    return false;
  };

  const roleLabel = user?.role === 'owner' ? 'المالك' : user?.role === 'admin' ? 'مدير' : 'مستخدم';

  return (
    <div className="min-h-screen bg-slate-50 flex" dir="rtl">
      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 right-0 w-72 bg-slate-900 text-slate-300 z-50 transform transition-transform duration-300 ${
          sidebarOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        } flex flex-col`}
      >
        <div className="p-5 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 overflow-hidden" style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandColor}dd)` }}>
              {branding.logo ? (
                <img src={company.logo} alt="logo" className="w-full h-full object-contain" />
              ) : (
                <Building2 className="w-6 h-6 text-white" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate font-heading">{branding.name_en || 'M.I. Metal Industries'}</h2>
              <p className="text-xs text-slate-400">{branding.name || 'ام اي للصناعات المعدنية'}</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-4">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter(canAccess);
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.title}>
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-3 mb-1.5">
                  {group.title}
                </h3>
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentPage === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          onNavigate(item.id);
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all ${
                          isActive
                            ? 'text-white font-semibold shadow-lg'
                            : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        }`}
                        style={isActive ? { backgroundColor: brandColor } : {}}
                      >
                        <Icon className="w-5 h-5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-700">
          <div className="flex items-center justify-between mb-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{user?.full_name}</p>
              <p className="text-xs text-slate-400">
                {roleLabel} {department && `· ${department.name}`}
              </p>
            </div>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-slate-800 hover:bg-red-900 text-slate-300 hover:text-white rounded-xl text-sm transition-all"
          >
            <LogOut className="w-4 h-4" />
            خروج
          </button>
        </div>
      </aside>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden bg-slate-900 text-white p-4 flex items-center justify-between sticky top-0 z-30">
          <button onClick={() => setSidebarOpen(true)}>
            <Menu className="w-6 h-6" />
          </button>
          <span className="text-sm font-semibold font-heading">{branding.name_en || 'M.I. Metal Industries'}</span>
          <button onClick={() => setSidebarOpen(false)} className={sidebarOpen ? 'hidden' : ''}>
            <X className="w-6 h-6 opacity-0" />
          </button>
        </header>

        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
