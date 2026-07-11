import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { BrandingProvider, useBranding } from './context/BrandingContext';
import LoginPage from './pages/LoginPage';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import ChartOfAccounts from './pages/ChartOfAccounts';
import JournalEntries from './pages/JournalEntries';
import FinancialStatements from './pages/FinancialStatements';
import AccountStatement from './pages/AccountStatement';
import Items from './pages/Items';
import StockMovements from './pages/StockMovements';
import BOM from './pages/BOM';
import Customers from './pages/Customers';
import Suppliers from './pages/Suppliers';
import SalesInvoices from './pages/SalesInvoices';
import PurchaseInvoices from './pages/PurchaseInvoices';
import Projects from './pages/Projects';
import PurchaseRequests from './pages/PurchaseRequests';
import ProductionOrders from './pages/ProductionOrders';
import ProductionReports from './pages/ProductionReports';
import Employees from './pages/Employees';
import Payroll from './pages/Payroll';
import Settings from './pages/Settings';
import CalendarPage from './pages/CalendarPage';

function AppContent() {
  const { user, loading: authLoading } = useAuth();
  const { branding, loading: brandingLoading } = useBranding();
  const [currentPage, setCurrentPage] = useState('dashboard');

  if (brandingLoading || authLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50">
        {branding.logo ? (
          <img src={branding.logo} alt="logo" className="h-16 mb-4 object-contain" style={{ maxWidth: '200px' }} />
        ) : (
          <div className="w-12 h-12 rounded-xl mb-4 flex items-center justify-center" style={{ background: branding.brand_color }}>
            <span className="text-white font-bold text-lg">{branding.name_en?.charAt(0) || 'M'}</span>
          </div>
        )}
        <div className="w-10 h-10 border-4 border-slate-200 rounded-full animate-spin" style={{ borderTopColor: branding.brand_color }} />
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard />;
      case 'chart-of-accounts':
        return <ChartOfAccounts />;
      case 'journal':
        return <JournalEntries />;
      case 'statements':
        return <FinancialStatements />;
      case 'account-statement':
        return <AccountStatement />;
      case 'items':
        return <Items />;
      case 'stock':
        return <StockMovements />;
      case 'bom':
        return <BOM />;
      case 'customers':
        return <Customers />;
      case 'suppliers':
        return <Suppliers />;
      case 'sales-invoices':
        return <SalesInvoices />;
      case 'purchase-invoices':
        return <PurchaseInvoices />;
      case 'projects':
        return <Projects />;
      case 'purchase-requests':
        return <PurchaseRequests />;
      case 'production-orders':
        return <ProductionOrders />;
      case 'production-reports':
        return <ProductionReports />;
      case 'employees':
        return <Employees />;
      case 'payroll':
        return <Payroll />;
      case 'settings':
        return <Settings />;
      case 'calendar':
        return <CalendarPage />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <Layout currentPage={currentPage} onNavigate={setCurrentPage}>
      {renderPage()}
    </Layout>
  );
}

export default function App() {
  return (
    <BrandingProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </BrandingProvider>
  );
}
