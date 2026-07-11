import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { PageHeader, Card, Button, Select } from '../components/ui';
import { formatCurrency, formatDate } from '../lib/utils';
import type { Account } from '../types';
import { Printer, FileText } from 'lucide-react';

export default function AccountStatement() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccount, setSelectedAccount] = useState('');
  const [lines, setLines] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [companyInfo, setCompanyInfo] = useState<any>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('accounts')
        .select('*')
        .eq('is_active', true)
        .eq('is_group', false)
        .order('code');
      if (data) setAccounts(data as Account[]);
      const { data: comp } = await supabase.from('company_settings').select('*').maybeSingle();
      if (comp) setCompanyInfo(comp);
    })();
  }, []);

  const loadStatement = useCallback(async () => {
    if (!selectedAccount) return;
    setLoading(true);
    let query = supabase
      .from('journal_lines')
      .select(`
        id, debit, credit, description,
        journal_entries!inner(entry_number, entry_date, description, reference, status)
      `)
      .eq('account_id', selectedAccount)
      .order('journal_entries.entry_date', { ascending: true });

    const { data } = await query;
    if (data) {
      const filtered = (data as any[]).filter((l) => {
        const entry = l.journal_entries;
        if (!entry || entry.status !== 'posted') return false;
        if (fromDate && entry.entry_date < fromDate) return false;
        if (toDate && entry.entry_date > toDate) return false;
        return true;
      });
      setLines(filtered);
    }
    setLoading(false);
  }, [selectedAccount, fromDate, toDate]);

  useEffect(() => {
    if (selectedAccount) loadStatement();
  }, [selectedAccount, loadStatement]);

  let runningBalance = 0;
  const account = accounts.find((a) => a.id === selectedAccount);

  return (
    <div dir="rtl">
      <div className="no-print">
        <PageHeader
          title="كشوف الحسابات"
          subtitle="كشف حساب تفصيلي لأي حساب من شجرة الحسابات"
          actions={
            <Button variant="secondary" onClick={() => window.print()} disabled={!selectedAccount}>
              <Printer className="w-4 h-4" />
              طباعة
            </Button>
          }
        />

        <Card className="p-4 mb-4">
          <div className="flex flex-wrap items-end gap-4">
            <Select
              label="اختر الحساب"
              value={selectedAccount}
              onChange={setSelectedAccount}
              options={accounts.map((a) => ({ value: a.id, label: `${a.code} - ${a.name}` }))}
              placeholder="اختر حساب..."
              className="min-w-64"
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

      {selectedAccount && (
        <div className="print-area bg-white rounded-2xl shadow-sm border border-slate-100 p-8">
          {/* Print header */}
          <div className="print-only text-center mb-6 pb-4 border-b-2 border-slate-300">
            {companyInfo?.logo && <img src={companyInfo.logo} alt="logo" className="h-16 mx-auto mb-2 object-contain" style={{ maxWidth: '200px' }} />}
            <h1 className="text-2xl font-bold text-slate-800">{companyInfo?.name || 'ام اي للصناعات المعدنية'}</h1>
            <p className="text-sm text-slate-600">{companyInfo?.name_en || 'M.I. Metal Industries'}</p>
            {companyInfo?.address && <p className="text-sm text-slate-600">{companyInfo.address}</p>}
            {companyInfo?.phone && <p className="text-sm text-slate-600 font-num">{companyInfo.phone}</p>}
          </div>

          <div className="mb-4">
            <h2 className="text-xl font-bold text-slate-800">كشف حساب</h2>
            <p className="text-sm text-slate-500 mt-1">
              الحساب: {account?.code} - {account?.name}
            </p>
            {(fromDate || toDate) && (
              <p className="text-sm text-slate-500">
                الفترة: {fromDate ? formatDate(fromDate) : 'البداية'} إلى {toDate ? formatDate(toDate) : 'اليوم'}
              </p>
            )}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="w-8 h-8 border-4 border-amber-200 border-t-amber-600 rounded-full animate-spin" />
            </div>
          ) : lines.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>لا توجد حركات على هذا الحساب في الفترة المحددة</p>
            </div>
          ) : (
            <table className="w-full">
              <thead className="bg-slate-50 border-b-2 border-slate-200">
                <tr>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">التاريخ</th>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">رقم القيد</th>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">البيان</th>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">مدين</th>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">دائن</th>
                  <th className="text-right px-4 py-3 text-sm font-semibold text-slate-700">الرصيد</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => {
                  runningBalance += (line.debit || 0) - (line.credit || 0);
                  return (
                    <tr key={line.id} className="border-b border-slate-50 hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-sm text-slate-600">{formatDate(line.journal_entries?.entry_date)}</td>
                      <td className="px-4 py-2.5 text-sm text-slate-600">{line.journal_entries?.entry_number}</td>
                      <td className="px-4 py-2.5 text-sm text-slate-700">
                        {line.description || line.journal_entries?.description || '-'}
                      </td>
                      <td className="px-4 py-2.5 text-sm text-slate-700">{line.debit > 0 ? formatCurrency(line.debit) : '-'}</td>
                      <td className="px-4 py-2.5 text-sm text-slate-700">{line.credit > 0 ? formatCurrency(line.credit) : '-'}</td>
                      <td className="px-4 py-2.5 text-sm font-medium text-slate-800">{formatCurrency(runningBalance)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-100 border-t-2 border-slate-300">
                <tr>
                  <td colSpan={3} className="px-4 py-3 text-sm font-bold text-slate-800">الرصيد النهائي</td>
                  <td className="px-4 py-3 text-sm font-bold text-slate-800">{formatCurrency(lines.reduce((s, l) => s + (l.debit || 0), 0))}</td>
                  <td className="px-4 py-3 text-sm font-bold text-slate-800">{formatCurrency(lines.reduce((s, l) => s + (l.credit || 0), 0))}</td>
                  <td className="px-4 py-3 text-sm font-bold text-slate-800">{formatCurrency(runningBalance)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
