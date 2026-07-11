import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Input, Select, Modal, Badge, EmptyState, Spinner } from '../components/ui';
import { formatCurrency, logActivity } from '../lib/utils';
import type { Payroll, Employee, Account } from '../types';
import { Wallet, Plus, CheckCircle, Printer, Trash2, Edit2, Sparkles } from 'lucide-react';

export default function PayrollPage() {
  const { user, canEdit, canEditModule, canDelete } = useAuth();
  const [payrolls, setPayrolls] = useState<Payroll[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editPayroll, setEditPayroll] = useState<Payroll | null>(null);
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [form, setForm] = useState({ employee_id: '', deductions: '0', advances: '0', incentives: '0', notes: '' });
  const [filterEmployee, setFilterEmployee] = useState('');

  const loadData = useCallback(async () => {
    const [payRes, empRes, accRes] = await Promise.all([
      supabase.from('payroll').select('*').order('created_at', { ascending: false }),
      supabase.from('employees').select('*').eq('status', 'active').order('name'),
      supabase.from('accounts').select('*').eq('is_active', true).eq('is_group', false).order('code'),
    ]);
    if (payRes.data) setPayrolls(payRes.data as Payroll[]);
    if (empRes.data) setEmployees(empRes.data as Employee[]);
    if (accRes.data) setAccounts(accRes.data as Account[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const filteredPayrolls = payrolls.filter((p) => {
    if (p.month !== currentMonth || p.year !== currentYear) return false;
    if (filterEmployee && p.employee_id !== filterEmployee) return false;
    return true;
  });

  const openEditPayroll = (pay: Payroll) => {
    setEditPayroll(pay);
    setForm({
      employee_id: pay.employee_id,
      deductions: String(pay.deductions || 0),
      advances: String(pay.advances || 0),
      incentives: String(pay.incentives || 0),
      notes: pay.notes || '',
    });
    setShowModal(true);
  };

  const handleDeletePayroll = async (pay: Payroll) => {
    if (!confirm('حذف هذا المرتب؟')) return;
    if (pay.journal_entry_id) {
      await supabase.from('journal_entries').delete().eq('id', pay.journal_entry_id);
    }
    await supabase.from('payroll').delete().eq('id', pay.id);
    await logActivity(user?.id || null, user?.full_name || null, `حذف مرتب ${employees.find((e) => e.id === pay.employee_id)?.name || ''}`, 'hr');
    loadData();
  };

  const generateMonthlyPayrolls = async () => {
    if (!confirm(`توليد مرتبات لكل الموظفين النشطين لشهر ${currentMonth}/${currentYear}؟`)) return;
    const activeEmployees = employees.filter((e) => e.status === 'active');
    if (activeEmployees.length === 0) { alert('لا يوجد موظفون نشطون'); return; }
    const { data: existing } = await supabase.from('payroll').select('employee_id').eq('month', currentMonth).eq('year', currentYear);
    const existingIds = new Set((existing || []).map((e: any) => e.employee_id));
    const toCreate = activeEmployees.filter((e) => !existingIds.has(e.id));
    if (toCreate.length === 0) { alert('تم توليد مرتبات هذا الشهر مسبقاً'); return; }
    const records = toCreate.map((e) => ({
      employee_id: e.id,
      month: currentMonth,
      year: currentYear,
      base_salary: e.base_salary || 0,
      allowances: e.allowances || 0,
      deductions: 0,
      advances: 0,
      incentives: 0,
      insurance: 0,
      net_salary: (e.base_salary || 0) + (e.allowances || 0),
      status: 'pending',
      notes: null,
    }));
    const { error } = await supabase.from('payroll').insert(records);
    if (error) { alert('خطأ: ' + error.message); return; }
    await logActivity(user?.id || null, user?.full_name || null, `توليد مرتبات ${currentMonth}/${currentYear} (${toCreate.length} موظف)`, 'hr');
    loadData();
  };

  const handleSave = async () => {
    if (!form.employee_id) return;
    const emp = employees.find((e) => e.id === form.employee_id);
    if (!emp) return;

    const baseSalary = emp.base_salary;
    const allowances = emp.allowances;
    const deductions = parseFloat(form.deductions) || 0;
    const advances = parseFloat(form.advances) || 0;
    const incentives = parseFloat(form.incentives) || 0;
    const netSalary = baseSalary + allowances + incentives - deductions - advances;

    if (editPayroll) {
      const netSalary = baseSalary + allowances + incentives - deductions - advances;
      const { error } = await supabase.from('payroll').update({
        deductions, advances, incentives, net_salary: netSalary, notes: form.notes || null,
        updated_at: new Date().toISOString(),
      }).eq('id', editPayroll.id);
      if (error) { alert('خطأ: ' + error.message); return; }
      await logActivity(user?.id || null, user?.full_name || null, `تعديل مرتب ${emp.name}`, 'hr');
    } else {
      const netSalary = baseSalary + allowances + incentives - deductions - advances;
      const { error } = await supabase.from('payroll').insert({
        employee_id: form.employee_id,
        month: currentMonth,
        year: currentYear,
        base_salary: baseSalary,
        allowances,
        deductions,
        advances,
        incentives,
        insurance: 0,
        net_salary: netSalary,
        status: 'pending',
        notes: form.notes || null,
      });
      if (error) { alert('خطأ: ' + error.message); return; }
      await logActivity(user?.id || null, user?.full_name || null, `إضافة مرتب لـ ${emp.name}`, 'hr');
    }
    setShowModal(false);
    setEditPayroll(null);
    setForm({ employee_id: '', deductions: '0', advances: '0', incentives: '0', notes: '' });
    loadData();
  };

  const postPayroll = async (pay: Payroll) => {
    const salaryAccount = accounts.find((a) => a.code === '4101');
    const cashAccount = accounts.find((a) => a.code === '1001');

    if (salaryAccount && cashAccount) {
      const { data: jeData } = await supabase.from('journal_entries').insert({
        entry_number: `JV-${currentYear}-${Date.now()}`,
        entry_date: new Date().toISOString().split('T')[0],
        description: `مرتب ${employees.find((e) => e.id === pay.employee_id)?.name} - ${currentMonth}/${currentYear}`,
        total_debit: pay.net_salary,
        total_credit: pay.net_salary,
        status: 'posted',
        source: 'payroll',
        created_by: user?.id,
      }).select().single();

      if (jeData) {
        await supabase.from('journal_lines').insert([
          { journal_entry_id: jeData.id, account_id: salaryAccount.id, debit: pay.net_salary, credit: 0, description: 'مرتب' },
          { journal_entry_id: jeData.id, account_id: cashAccount.id, debit: 0, credit: pay.net_salary, description: 'صرف مرتب' },
        ]);
        await supabase.from('payroll').update({ status: 'paid', journal_entry_id: jeData.id }).eq('id', pay.id);
      }
    }
    loadData();
  };

  const totalNet = filteredPayrolls.reduce((s, p) => s + p.net_salary, 0);

  if (loading) return <Spinner />;

  const monthOptions = [
    { value: '1', label: 'يناير' }, { value: '2', label: 'فبراير' }, { value: '3', label: 'مارس' },
    { value: '4', label: 'أبريل' }, { value: '5', label: 'مايو' }, { value: '6', label: 'يونيو' },
    { value: '7', label: 'يوليو' }, { value: '8', label: 'أغسطس' }, { value: '9', label: 'سبتمبر' },
    { value: '10', label: 'أكتوبر' }, { value: '11', label: 'نوفمبر' }, { value: '12', label: 'ديسمبر' },
  ];

  return (
    <div dir="rtl">
      <PageHeader title="المرتبات" subtitle="إدارة رواتب الموظفين"
        actions={canEditModule('hr') && (
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={generateMonthlyPayrolls}><Sparkles className="w-4 h-4" /> توليد مرتبات الشهر</Button>
            <Button onClick={() => { setEditPayroll(null); setForm({ employee_id: '', deductions: '0', advances: '0', incentives: '0', notes: '' }); setShowModal(true); }}><Plus className="w-4 h-4" /> إضافة مرتب</Button>
          </div>
        )} />

      <Card className="p-4 mb-4">
        <div className="flex flex-wrap items-end gap-4">
          <Select label="الشهر" value={String(currentMonth)} onChange={(v) => setCurrentMonth(parseInt(v))} options={monthOptions} />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">السنة</label>
            <input type="number" value={currentYear} onChange={(e) => setCurrentYear(parseInt(e.target.value) || currentYear)}
              className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none font-num" />
          </div>
          <Select label="الموظف" value={filterEmployee} onChange={setFilterEmployee}
            options={[{ value: '', label: 'كل الموظفين' }, ...employees.map((e) => ({ value: e.id, label: e.name }))]} />
          <Button variant="secondary" onClick={() => window.print()}><Printer className="w-4 h-4" /> طباعة</Button>
        </div>
      </Card>

      <div className="print-area">
        <div className="print-only text-center mb-6 pb-4 border-b-2 border-slate-300">
          <h1 className="text-2xl font-bold text-slate-800 font-heading">M.I. Metal Industries</h1>
          <p className="text-sm text-slate-600 font-num">كشف مرتبات - {currentMonth}/{currentYear}</p>
        </div>

        <Card className="overflow-hidden">
          {filteredPayrolls.length === 0 ? (
            <EmptyState icon={Wallet} title="لا توجد مرتبات في هذه الفترة" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-100">
                  <tr>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الموظف</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الأساسي</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">البدلات</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الحوافز</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الخصومات</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">السلف</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الصافي</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الحالة</th>
                    {canEdit && <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إجراء</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {filteredPayrolls.map((pay) => (
                    <tr key={pay.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm font-medium text-slate-700">{employees.find((e) => e.id === pay.employee_id)?.name || '-'}</td>
                      <td className="px-4 py-3 text-sm text-slate-700 font-num">{formatCurrency(pay.base_salary)}</td>
                      <td className="px-4 py-3 text-sm text-slate-700 font-num">{formatCurrency(pay.allowances)}</td>
                      <td className="px-4 py-3 text-sm text-emerald-600 font-num">{formatCurrency(pay.incentives || 0)}</td>
                      <td className="px-4 py-3 text-sm text-red-600 font-num">{formatCurrency(pay.deductions)}</td>
                      <td className="px-4 py-3 text-sm text-red-600 font-num">{formatCurrency(pay.advances || 0)}</td>
                      <td className="px-4 py-3 text-sm font-bold text-slate-800 font-num">{formatCurrency(pay.net_salary)}</td>
                      <td className="px-4 py-3"><Badge variant={pay.status === 'paid' ? 'success' : 'warning'}>{pay.status === 'paid' ? 'مدفوع' : 'معلق'}</Badge></td>
                      {canEdit && (
                        <td className="px-4 py-3 text-center">
                          {pay.status === 'pending' && (
                            <button onClick={() => postPayroll(pay)} className="p-1.5 text-emerald-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg" title="ترحيل للقيد">
                              <CheckCircle className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      )}
                      {(canEditModule('hr') || canDelete('hr')) && (
                        <td className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {canEditModule('hr') && pay.status === 'pending' && (
                              <button onClick={() => openEditPayroll(pay)} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg" title="تعديل">
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete('hr') && (
                              <button onClick={() => handleDeletePayroll(pay)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="حذف">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-100 border-t-2 border-slate-200">
                  <tr>
                    <td colSpan={7} className="px-4 py-3 text-sm font-bold text-slate-800">إجمالي المرتبات</td>
                    <td className="px-4 py-3 text-sm font-bold text-amber-700 font-num">{formatCurrency(totalNet)}</td>
                    {canEdit && <td></td>}
                    {(canEditModule('hr') || canDelete('hr')) && <td></td>}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editPayroll ? 'تعديل مرتب' : 'إضافة مرتب'}>
        <div className="space-y-4">
          <Select label="الموظف" value={form.employee_id} onChange={(v) => setForm({ ...form, employee_id: v })}
            options={employees.map((e) => ({ value: e.id, label: e.name }))} placeholder="اختر موظف..." required disabled={!!editPayroll} />
          <div className="grid grid-cols-2 gap-4">
            <Input label="الحوافز" type="number" value={form.incentives} onChange={(v) => setForm({ ...form, incentives: v })} />
            <Input label="الخصومات" type="number" value={form.deductions} onChange={(v) => setForm({ ...form, deductions: v })} />
            <Input label="السلف" type="number" value={form.advances} onChange={(v) => setForm({ ...form, advances: v })} />
          </div>
          <Input label="ملاحظات" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>إلغاء</Button>
            <Button onClick={handleSave}>حفظ</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
