import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Input, TextArea, Modal, Badge, EmptyState, Spinner } from '../components/ui';
import { formatCurrency, formatDate, todayISO, generateDocNumber, logActivity } from '../lib/utils';
import type { Account, JournalEntry, JournalLine } from '../types';
import { Plus, Trash2, FileText, Eye, Edit2, Search } from 'lucide-react';

export default function JournalEntries() {
  const { user, canEdit } = useAuth();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [viewEntry, setViewEntry] = useState<JournalEntry | null>(null);
  const [viewLines, setViewLines] = useState<JournalLine[]>([]);
  const [viewAccountNames, setViewAccountNames] = useState<Record<string, string>>({});
  const [editEntry, setEditEntry] = useState<JournalEntry | null>(null);
  const [search, setSearch] = useState('');

  const [form, setForm] = useState({
    entry_date: todayISO(),
    reference: '',
    description: '',
    lines: [{ account_id: '', debit: '0', credit: '0' }, { account_id: '', debit: '0', credit: '0' }],
  });

  const loadData = useCallback(async () => {
    const [entriesRes, accountsRes] = await Promise.all([
      supabase.from('journal_entries').select('*').order('entry_date', { ascending: false }).limit(100),
      supabase.from('accounts').select('*').eq('is_active', true).order('code'),
    ]);
    if (entriesRes.data) setEntries(entriesRes.data as JournalEntry[]);
    if (accountsRes.data) setAccounts(accountsRes.data as Account[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeLeafAccounts = accounts.filter((a) => !a.is_group);

  const updateLine = (index: number, field: string, value: string) => {
    const lines = [...form.lines];
    lines[index] = { ...lines[index], [field]: value };
    setForm({ ...form, lines });
  };

  const addLine = () => {
    setForm({ ...form, lines: [...form.lines, { account_id: '', debit: '0', credit: '0' }] });
  };

  const removeLine = (index: number) => {
    if (form.lines.length <= 2) return;
    setForm({ ...form, lines: form.lines.filter((_, i) => i !== index) });
  };

  const totalDebit = form.lines.reduce((s, l) => s + (parseFloat(l.debit) || 0), 0);
  const totalCredit = form.lines.reduce((s, l) => s + (parseFloat(l.credit) || 0), 0);
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01 && totalDebit > 0;

  const openAdd = () => {
    setEditEntry(null);
    setForm({
      entry_date: todayISO(),
      reference: '',
      description: '',
      lines: [{ account_id: '', debit: '0', credit: '0' }, { account_id: '', debit: '0', credit: '0' }],
    });
    setShowModal(true);
  };

  const openEdit = async (entry: JournalEntry) => {
    const { data: lines } = await supabase
      .from('journal_lines')
      .select('*')
      .eq('journal_entry_id', entry.id);
    if (lines) {
      setForm({
        entry_date: entry.entry_date,
        reference: entry.reference || '',
        description: entry.description || '',
        lines: (lines as JournalLine[]).map((l) => ({
          account_id: l.account_id,
          debit: String(l.debit),
          credit: String(l.credit),
        })),
      });
      setEditEntry(entry);
      setShowModal(true);
    }
  };

  const handleSave = async () => {
    if (!isBalanced) {
      alert('القيود غير متوازنة - يجب أن يساوي المدين الدائن');
      return;
    }
    if (form.lines.some((l) => !l.account_id)) {
      alert('يجب اختيار حساب لكل سطر');
      return;
    }

    if (editEntry) {
      // Update existing entry
      const { error: entryError } = await supabase
        .from('journal_entries')
        .update({
          entry_date: form.entry_date,
          reference: form.reference || null,
          description: form.description || null,
          total_debit: totalDebit,
          total_credit: totalCredit,
          updated_at: new Date().toISOString(),
        })
        .eq('id', editEntry.id);

      if (entryError) {
        alert('خطأ في تعديل القيد: ' + entryError.message);
        return;
      }

      // Delete old lines and insert new ones
      await supabase.from('journal_lines').delete().eq('journal_entry_id', editEntry.id);

      const lines = form.lines.map((l) => ({
        journal_entry_id: editEntry.id,
        account_id: l.account_id,
        debit: parseFloat(l.debit) || 0,
        credit: parseFloat(l.credit) || 0,
      }));

      const { error: linesError } = await supabase.from('journal_lines').insert(lines);
      if (linesError) {
        alert('خطأ في حفظ سطور القيد: ' + linesError.message);
        return;
      }

      await logActivity(user?.id || null, user?.full_name || null, `تعديل قيد يومية ${editEntry.entry_number}`, 'accounts', form.description);
    } else {
      // Create new entry
      const entryNumber = generateDocNumber('JV');
      const { data: entryData, error: entryError } = await supabase
        .from('journal_entries')
        .insert({
          entry_number: entryNumber,
          entry_date: form.entry_date,
          reference: form.reference || null,
          description: form.description || null,
          total_debit: totalDebit,
          total_credit: totalCredit,
          status: 'posted',
          source: 'manual',
          created_by: user?.id,
        })
        .select()
        .single();

      if (entryError || !entryData) {
        alert('خطأ في حفظ القيد: ' + entryError?.message);
        return;
      }

      const lines = form.lines.map((l) => ({
        journal_entry_id: entryData.id,
        account_id: l.account_id,
        debit: parseFloat(l.debit) || 0,
        credit: parseFloat(l.credit) || 0,
      }));

      const { error: linesError } = await supabase.from('journal_lines').insert(lines);
      if (linesError) {
        alert('خطأ في حفظ سطور القيد: ' + linesError.message);
        return;
      }

      await logActivity(user?.id || null, user?.full_name || null, `إضافة قيد يومية ${entryNumber}`, 'accounts', form.description);
    }

    setShowModal(false);
    setForm({
      entry_date: todayISO(),
      reference: '',
      description: '',
      lines: [{ account_id: '', debit: '0', credit: '0' }, { account_id: '', debit: '0', credit: '0' }],
    });
    loadData();
  };

  const handleDelete = async (entry: JournalEntry) => {
    if (!confirm(`هل أنت متأكد من حذف القيد رقم ${entry.entry_number}؟`)) return;
    const { error } = await supabase.from('journal_entries').delete().eq('id', entry.id);
    if (error) {
      alert('لا يمكن حذف هذا القيد لوجود ارتباطات أخرى');
      return;
    }
    await logActivity(user?.id || null, user?.full_name || null, `حذف قيد يومية ${entry.entry_number}`, 'accounts');
    loadData();
  };

  const viewEntryDetails = async (entry: JournalEntry) => {
    setViewEntry(entry);
    const { data: lines } = await supabase
      .from('journal_lines')
      .select('*')
      .eq('journal_entry_id', entry.id);
    if (lines) {
      setViewLines(lines as JournalLine[]);
      const names: Record<string, string> = {};
      for (const line of lines) {
        const acc = accounts.find((a) => a.id === line.account_id);
        if (acc) names[line.account_id] = `${acc.code} - ${acc.name}`;
      }
      setViewAccountNames(names);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div dir="rtl">
      <PageHeader
        title="القيود اليومية"
        subtitle="إدارة القيود المحاسبية - كل القيود مرتبطة بشجرة الحسابات"
        actions={
          canEdit && (
            <Button onClick={openAdd}>
              <Plus className="w-4 h-4" />
              قيد جديد
            </Button>
          )
        }
      />

      <Card className="p-4 mb-4 no-print">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم القيد، الوصف، المرجع..."
            className="w-full pr-11 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {entries.length === 0 ? (
          <EmptyState icon={FileText} title="لا توجد قيود" subtitle="ابدأ بإضافة قيد يومي جديد" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">رقم القيد</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">التاريخ</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">البيان</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">مدين</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">دائن</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {entries.filter((e) => {
                  if (!search) return true;
                  const s = search.toLowerCase();
                  return e.entry_number?.toLowerCase().includes(s) ||
                         e.description?.toLowerCase().includes(s) ||
                         e.reference?.toLowerCase().includes(s);
                }).map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 text-sm font-medium text-slate-700 font-num">{entry.entry_number}</td>
                    <td className="px-4 py-3 text-sm text-slate-500 font-num">{formatDate(entry.entry_date)}</td>
                    <td className="px-4 py-3 text-sm text-slate-600 max-w-xs truncate">{entry.description || '-'}</td>
                    <td className="px-4 py-3 text-sm text-slate-700 font-num">{formatCurrency(entry.total_debit)}</td>
                    <td className="px-4 py-3 text-sm text-slate-700 font-num">{formatCurrency(entry.total_credit)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => viewEntryDetails(entry)}
                          className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                          title="عرض"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <>
                            <button
                              onClick={() => openEdit(entry)}
                              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              title="تعديل"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(entry)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="حذف"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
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

      {/* Add/Edit Modal */}
      <Modal open={showModal} onClose={() => setShowModal(false)} title={editEntry ? 'تعديل قيد يومي' : 'قيد يومي جديد'} size="lg">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input label="التاريخ" type="date" value={form.entry_date} onChange={(v) => setForm({ ...form, entry_date: v })} required />
            <Input label="المرجع" value={form.reference} onChange={(v) => setForm({ ...form, reference: v })} placeholder="رقم مرجعي" />
          </div>
          <TextArea label="البيان" value={form.description} onChange={(v) => setForm({ ...form, description: v })} placeholder="وصف القيد" />

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600">الحساب</th>
                  <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600 w-32">مدين</th>
                  <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600 w-32">دائن</th>
                  <th className="w-10"></th>
                </tr>
              </thead>
              <tbody>
                {form.lines.map((line, i) => (
                  <tr key={i} className="border-t border-slate-50">
                    <td className="px-3 py-2">
                      <select
                        value={line.account_id}
                        onChange={(e) => updateLine(i, 'account_id', e.target.value)}
                        className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-1 focus:ring-amber-500"
                      >
                        <option value="">اختر الحساب</option>
                        {activeLeafAccounts.map((a) => (
                          <option key={a.id} value={a.id}>{a.code} - {a.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        value={line.debit}
                        onChange={(e) => updateLine(i, 'debit', e.target.value)}
                        className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-1 focus:ring-amber-500 font-num"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        value={line.credit}
                        onChange={(e) => updateLine(i, 'credit', e.target.value)}
                        className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-1 focus:ring-amber-500 font-num"
                      />
                    </td>
                    <td className="px-3 py-2 text-center">
                      {form.lines.length > 2 && (
                        <button onClick={() => removeLine(i)} className="text-red-400 hover:text-red-600">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 border-t-2 border-slate-200">
                <tr>
                  <td className="px-3 py-2 text-sm font-semibold text-slate-700">الإجمالي</td>
                  <td className="px-3 py-2 text-sm font-bold text-slate-800 font-num">{formatCurrency(totalDebit)}</td>
                  <td className="px-3 py-2 text-sm font-bold text-slate-800 font-num">{formatCurrency(totalCredit)}</td>
                  <td></td>
                </tr>
                <tr>
                  <td colSpan={3} className="px-3 py-2">
                    <Badge variant={isBalanced ? 'success' : 'danger'}>
                      {isBalanced ? 'متوازن' : `الفرق: ${formatCurrency(Math.abs(totalDebit - totalCredit))}`}
                    </Badge>
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={addLine}>
              <Plus className="w-4 h-4" />
              سطر جديد
            </Button>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>إلغاء</Button>
            <Button onClick={handleSave} disabled={!isBalanced}>{editEntry ? 'حفظ التعديل' : 'حفظ القيد'}</Button>
          </div>
        </div>
      </Modal>

      {/* View Modal */}
      <Modal open={!!viewEntry} onClose={() => setViewEntry(null)} title={`قيد رقم ${viewEntry?.entry_number || ''}`}>
        {viewEntry && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-slate-500">التاريخ: </span>
                <span className="font-medium text-slate-700 font-num">{formatDate(viewEntry.entry_date)}</span>
              </div>
              <div>
                <span className="text-slate-500">المرجع: </span>
                <span className="font-medium text-slate-700 font-num">{viewEntry.reference || '-'}</span>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500">البيان: </span>
                <span className="font-medium text-slate-700">{viewEntry.description || '-'}</span>
              </div>
            </div>
            <table className="w-full border border-slate-200 rounded-xl overflow-hidden">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-right px-4 py-2 text-xs font-semibold text-slate-600">الحساب</th>
                  <th className="text-right px-4 py-2 text-xs font-semibold text-slate-600">مدين</th>
                  <th className="text-right px-4 py-2 text-xs font-semibold text-slate-600">دائن</th>
                </tr>
              </thead>
              <tbody>
                {viewLines.map((line) => (
                  <tr key={line.id} className="border-t border-slate-50">
                    <td className="px-4 py-2 text-sm text-slate-700">{viewAccountNames[line.account_id] || '-'}</td>
                    <td className="px-4 py-2 text-sm text-slate-700 font-num">{formatCurrency(line.debit)}</td>
                    <td className="px-4 py-2 text-sm text-slate-700 font-num">{formatCurrency(line.credit)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 border-t-2 border-slate-200">
                <tr>
                  <td className="px-4 py-2 text-sm font-semibold">الإجمالي</td>
                  <td className="px-4 py-2 text-sm font-bold font-num">{formatCurrency(viewEntry.total_debit)}</td>
                  <td className="px-4 py-2 text-sm font-bold font-num">{formatCurrency(viewEntry.total_credit)}</td>
                </tr>
              </tfoot>
            </table>
            {canEdit && (
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => { setViewEntry(null); openEdit(viewEntry); }}>
                  <Edit2 className="w-4 h-4" /> تعديل
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
