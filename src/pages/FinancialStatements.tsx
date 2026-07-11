import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { PageHeader, Card, Button, Select } from '../components/ui';
import { formatCurrency, formatDate } from '../lib/utils';
import type { Account } from '../types';
import { FileText, Printer, BookOpen, Scale } from 'lucide-react';

type StatementType = 'trial-balance' | 'income-statement' | 'balance-sheet';

interface AccountBalance {
  account: Account;
  debit: number;
  credit: number;
}

export default function FinancialStatements() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [statementType, setStatementType] = useState<StatementType>('trial-balance');
  const [balances, setBalances] = useState<AccountBalance[]>([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [companyInfo, setCompanyInfo] = useState<any>(null);

  const loadAccounts = useCallback(async () => {
    const { data } = await supabase.from('accounts').select('*').eq('is_active', true).order('code');
    if (data) setAccounts(data as Account[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAccounts();
    supabase.from('company_settings').select('*').maybeSingle().then(({ data }) => {
      if (data) setCompanyInfo(data);
    });
  }, [loadAccounts]);

  const calculateBalances = useCallback(async () => {
    let query = supabase
      .from('journal_lines')
      .select('debit, credit, account_id, journal_entries!inner(entry_date, status)');

    // Apply date filter if provided
    if (fromDate || toDate) {
      if (fromDate) query = query.gte('journal_entries.entry_date', fromDate);
      if (toDate) query = query.lte('journal_entries.entry_date', toDate);
    }

    const { data: lines } = await query;
    if (!lines) return;

    const balanceMap: Record<string, { debit: number; credit: number }> = {};

    (lines as any[]).forEach((line) => {
      const entry = line.journal_entries;
      if (!entry || entry.status !== 'posted') return;

      if (!balanceMap[line.account_id]) {
        balanceMap[line.account_id] = { debit: 0, credit: 0 };
      }
      balanceMap[line.account_id].debit += line.debit || 0;
      balanceMap[line.account_id].credit += line.credit || 0;
    });

    const result: AccountBalance[] = accounts
      .filter((a) => !a.is_group)
      .map((account) => ({
        account,
        debit: balanceMap[account.id]?.debit || 0,
        credit: balanceMap[account.id]?.credit || 0,
      }));

    setBalances(result);
  }, [accounts, fromDate, toDate]);

  useEffect(() => {
    if (accounts.length > 0) calculateBalances();
  }, [accounts, calculateBalances]);

  const getNetBalance = (b: AccountBalance): number => {
    if (b.account.balance_type === 'debit') {
      return b.debit - b.credit;
    }
    return b.credit - b.debit;
  };

  // Trial Balance
  const trialBalance = balances.filter((b) => b.debit > 0 || b.credit > 0);
  const totalDebit = trialBalance.reduce((s, b) => s + b.debit, 0);
  const totalCredit = trialBalance.reduce((s, b) => s + b.credit, 0);

  // Income Statement
  const incomeAccounts = balances.filter((b) =>
    b.account.account_type === 'revenue' || b.account.account_type === 'expense'
  );
  const totalRevenue = incomeAccounts
    .filter((b) => b.account.account_type === 'revenue')
    .reduce((s, b) => s + getNetBalance(b), 0);
  const totalExpenses = incomeAccounts
    .filter((b) => b.account.account_type === 'expense')
    .reduce((s, b) => s + getNetBalance(b), 0);
  const netProfit = totalRevenue - totalExpenses;

  // Balance Sheet
  const assetAccounts = balances.filter((b) => b.account.account_type === 'asset');
  const liabilityAccounts = balances.filter((b) => b.account.account_type === 'liability');
  const equityAccounts = balances.filter((b) => b.account.account_type === 'equity');
  const totalAssets = assetAccounts.reduce((s, b) => s + getNetBalance(b), 0);
  const totalLiabilities = liabilityAccounts.reduce((s, b) => s + getNetBalance(b), 0);
  const totalEquity = equityAccounts.reduce((s, b) => s + getNetBalance(b), 0) + netProfit;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="w-8 h-8 border-4 border-amber-200 border-t-amber-600 rounded-full animate-spin" />
      </div>
    );
  }

  const handlePrint = () => {
    window.print();
  };

  return (
    <div dir="rtl">
      <div className="no-print">
        <PageHeader
          title="القوائم المالية"
          subtitle="ميزان المراجعة - قائمة الدخل - الميزانية العمومية"
          actions={
            <Button variant="secondary" onClick={handlePrint}>
              <Printer className="w-4 h-4" />
              طباعة
            </Button>
          }
        />

        <Card className="p-4 mb-4">
          <div className="flex flex-wrap items-end gap-4">
            <Select
              label="نوع القائمة"
              value={statementType}
              onChange={(v) => setStatementType(v as StatementType)}
              options={[
                { value: 'trial-balance', label: 'ميزان المراجعة' },
                { value: 'income-statement', label: 'قائمة الدخل' },
                { value: 'balance-sheet', label: 'الميزانية العمومية' },
              ]}
            />
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">من تاريخ</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">إلى تاريخ</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
              />
            </div>
          </div>
        </Card>
      </div>

      {/* Print container */}
      <div className="print-area bg-white rounded-2xl shadow-sm border border-slate-100 p-8" dir="rtl">
        {/* Print header */}
        <div className="print-only text-center mb-6 pb-4 border-b-2 border-slate-300">
          {companyInfo?.logo && <img src={companyInfo.logo} alt="logo" className="h-16 mx-auto mb-2 object-contain" style={{ maxWidth: '200px' }} />}
          <h1 className="text-2xl font-bold text-slate-800">{companyInfo?.name || 'ام اي للصناعات المعدنية'}</h1>
          <p className="text-sm text-slate-600">{companyInfo?.name_en || 'M.I. Metal Industries'}</p>
          {companyInfo?.address && <p className="text-sm text-slate-600">{companyInfo.address}</p>}
          {companyInfo?.phone && <p className="text-sm text-slate-600 font-num">{companyInfo.phone}</p>}
        </div>

        {/* Trial Balance */}
        {statementType === 'trial-balance' && (
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Scale className="w-6 h-6 text-amber-600 no-print" />
              <h2 className="text-xl font-bold text-slate-800">ميزان المراجعة</h2>
            </div>
            {(fromDate || toDate) && (
              <p className="text-sm text-slate-500 mb-4">
                الفترة: {fromDate ? formatDate(fromDate) : 'البداية'} إلى {toDate ? formatDate(toDate) : 'اليوم'}
              </p>
            )}
            <table className="w-full">
              <thead className="bg-slate-50 border-b-2 border-slate-200">
                <tr>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">كود</th>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">اسم الحساب</th>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">مدين</th>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">دائن</th>
                </tr>
              </thead>
              <tbody>
                {trialBalance.map((b) => (
                  <tr key={b.account.id} className="border-b border-slate-50">
                    <td className="px-4 py-2.5 text-sm text-slate-600">{b.account.code}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{b.account.name}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{b.debit > 0 ? formatCurrency(b.debit) : '-'}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{b.credit > 0 ? formatCurrency(b.credit) : '-'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-100 border-t-2 border-slate-300">
                <tr>
                  <td colSpan={2} className="px-4 py-3 text-sm font-bold text-slate-800">الإجمالي</td>
                  <td className="px-4 py-3 text-sm font-bold text-slate-800">{formatCurrency(totalDebit)}</td>
                  <td className="px-4 py-3 text-sm font-bold text-slate-800">{formatCurrency(totalCredit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Income Statement */}
        {statementType === 'income-statement' && (
          <div>
            <div className="flex items-center gap-2 mb-4">
              <FileText className="w-6 h-6 text-amber-600 no-print" />
              <h2 className="text-xl font-bold text-slate-800">قائمة الدخل</h2>
            </div>
            {(fromDate || toDate) && (
              <p className="text-sm text-slate-500 mb-4">
                الفترة: {fromDate ? formatDate(fromDate) : 'البداية'} إلى {toDate ? formatDate(toDate) : 'اليوم'}
              </p>
            )}
            <table className="w-full">
              <thead className="bg-slate-50 border-b-2 border-slate-200">
                <tr>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">كود</th>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">اسم الحساب</th>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">القيمة</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-emerald-50 border-b border-slate-100">
                  <td colSpan={3} className="px-4 py-2.5 text-sm font-bold text-emerald-800">الإيرادات</td>
                </tr>
                {incomeAccounts.filter((b) => b.account.account_type === 'revenue' && getNetBalance(b) !== 0).map((b) => (
                  <tr key={b.account.id} className="border-b border-slate-50">
                    <td className="px-4 py-2.5 text-sm text-slate-600">{b.account.code}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{b.account.name}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{formatCurrency(getNetBalance(b))}</td>
                  </tr>
                ))}
                <tr className="bg-emerald-50 border-b-2 border-emerald-200">
                  <td colSpan={2} className="px-4 py-3 text-sm font-bold text-slate-800">إجمالي الإيرادات</td>
                  <td className="px-4 py-3 text-sm font-bold text-emerald-700">{formatCurrency(totalRevenue)}</td>
                </tr>
                <tr className="bg-orange-50 border-b border-slate-100">
                  <td colSpan={3} className="px-4 py-2.5 text-sm font-bold text-orange-800">المصروفات</td>
                </tr>
                {incomeAccounts.filter((b) => b.account.account_type === 'expense' && getNetBalance(b) !== 0).map((b) => (
                  <tr key={b.account.id} className="border-b border-slate-50">
                    <td className="px-4 py-2.5 text-sm text-slate-600">{b.account.code}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{b.account.name}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{formatCurrency(getNetBalance(b))}</td>
                  </tr>
                ))}
                <tr className="bg-orange-50 border-b-2 border-orange-200">
                  <td colSpan={2} className="px-4 py-3 text-sm font-bold text-slate-800">إجمالي المصروفات</td>
                  <td className="px-4 py-3 text-sm font-bold text-orange-700">{formatCurrency(totalExpenses)}</td>
                </tr>
              </tbody>
              <tfoot className={`border-t-2 ${netProfit >= 0 ? 'bg-emerald-100' : 'bg-red-100'}`}>
                <tr>
                  <td colSpan={2} className="px-4 py-3 text-sm font-bold text-slate-800">{netProfit >= 0 ? 'صافي الربح' : 'صافي الخسارة'}</td>
                  <td className={`px-4 py-3 text-sm font-bold ${netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>{formatCurrency(Math.abs(netProfit))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Balance Sheet */}
        {statementType === 'balance-sheet' && (
          <div>
            <div className="flex items-center gap-2 mb-4">
              <BookOpen className="w-6 h-6 text-amber-600 no-print" />
              <h2 className="text-xl font-bold text-slate-800">الميزانية العمومية</h2>
            </div>
            <p className="text-sm text-slate-500 mb-4">كما في {toDate ? formatDate(toDate) : formatDate(new Date())}</p>

            <table className="w-full">
              <thead className="bg-slate-50 border-b-2 border-slate-200">
                <tr>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">كود</th>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">اسم الحساب</th>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">القيمة</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-blue-50 border-b border-slate-100">
                  <td colSpan={3} className="px-4 py-2.5 text-sm font-bold text-blue-800">الأصول</td>
                </tr>
                {assetAccounts.filter((b) => getNetBalance(b) !== 0).map((b) => (
                  <tr key={b.account.id} className="border-b border-slate-50">
                    <td className="px-4 py-2.5 text-sm text-slate-600">{b.account.code}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{b.account.name}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{formatCurrency(getNetBalance(b))}</td>
                  </tr>
                ))}
                <tr className="bg-blue-50 border-b-2 border-blue-200">
                  <td colSpan={2} className="px-4 py-3 text-sm font-bold text-slate-800">إجمالي الأصول</td>
                  <td className="px-4 py-3 text-sm font-bold text-blue-700">{formatCurrency(totalAssets)}</td>
                </tr>

                <tr className="bg-red-50 border-b border-slate-100">
                  <td colSpan={3} className="px-4 py-2.5 text-sm font-bold text-red-800">الخصوم</td>
                </tr>
                {liabilityAccounts.filter((b) => getNetBalance(b) !== 0).map((b) => (
                  <tr key={b.account.id} className="border-b border-slate-50">
                    <td className="px-4 py-2.5 text-sm text-slate-600">{b.account.code}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{b.account.name}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{formatCurrency(getNetBalance(b))}</td>
                  </tr>
                ))}
                <tr className="bg-red-50 border-b-2 border-red-200">
                  <td colSpan={2} className="px-4 py-3 text-sm font-bold text-slate-800">إجمالي الخصوم</td>
                  <td className="px-4 py-3 text-sm font-bold text-red-700">{formatCurrency(totalLiabilities)}</td>
                </tr>

                <tr className="bg-slate-50 border-b border-slate-100">
                  <td colSpan={3} className="px-4 py-2.5 text-sm font-bold text-slate-800">حقوق الملكية</td>
                </tr>
                {equityAccounts.filter((b) => getNetBalance(b) !== 0).map((b) => (
                  <tr key={b.account.id} className="border-b border-slate-50">
                    <td className="px-4 py-2.5 text-sm text-slate-600">{b.account.code}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{b.account.name}</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{formatCurrency(getNetBalance(b))}</td>
                  </tr>
                ))}
                {netProfit !== 0 && (
                  <tr className="border-b border-slate-50">
                    <td className="px-4 py-2.5 text-sm text-slate-600">-</td>
                    <td className="px-4 py-2.5 text-sm text-slate-600">صافي الربح / الخسارة</td>
                    <td className="px-4 py-2.5 text-sm text-slate-700">{formatCurrency(netProfit)}</td>
                  </tr>
                )}
                <tr className="bg-slate-50 border-b-2 border-slate-200">
                  <td colSpan={2} className="px-4 py-3 text-sm font-bold text-slate-800">إجمالي حقوق الملكية</td>
                  <td className="px-4 py-3 text-sm font-bold text-slate-700">{formatCurrency(totalEquity)}</td>
                </tr>
              </tbody>
              <tfoot className="bg-slate-100 border-t-2 border-slate-300">
                <tr>
                  <td colSpan={2} className="px-4 py-3 text-sm font-bold text-slate-800">إجمالي الخصوم وحقوق الملكية</td>
                  <td className="px-4 py-3 text-sm font-bold text-slate-800">{formatCurrency(totalLiabilities + totalEquity)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
