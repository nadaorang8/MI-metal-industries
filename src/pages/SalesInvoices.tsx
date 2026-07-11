import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Input, Select, TextArea, Modal, EmptyState, Spinner } from '../components/ui';
import { formatCurrency, formatDate, todayISO, generateDocNumber, logActivity } from '../lib/utils';
import type { Customer, Item, SalesInvoice, SalesInvoiceItem, Project } from '../types';
import { Plus, Eye, Printer, FileText, Trash2, Search } from 'lucide-react';

export default function SalesInvoices() {
  const { user, canEdit, canDelete, canEditModule } = useAuth();
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [viewInvoice, setViewInvoice] = useState<SalesInvoice | null>(null);
  const [viewItems, setViewItems] = useState<SalesInvoiceItem[]>([]);
  const [viewCustomer, setViewCustomer] = useState<Customer | null>(null);
  const [companyInfo, setCompanyInfo] = useState<any>(null);
  const [search, setSearch] = useState('');

  const [form, setForm] = useState({
    invoice_date: todayISO(),
    customer_id: '',
    project_id: '',
    notes: '',
    lines: [{ item_id: '', quantity: '1', unit_price: '0' }],
  });

  const loadData = useCallback(async () => {
    const [invRes, custRes, itemRes, projRes, compRes] = await Promise.all([
      supabase.from('sales_invoices').select('*').order('invoice_date', { ascending: false }).limit(100),
      supabase.from('customers').select('*').order('name'),
      supabase.from('items').select('*').eq('is_active', true).order('name'),
      supabase.from('projects').select('*').eq('status', 'active').order('name'),
      supabase.from('company_settings').select('*').maybeSingle(),
    ]);
    if (invRes.data) setInvoices(invRes.data as SalesInvoice[]);
    if (custRes.data) setCustomers(custRes.data as Customer[]);
    if (itemRes.data) setItems(itemRes.data as Item[]);
    if (projRes.data) setProjects(projRes.data as Project[]);
    if (compRes.data) setCompanyInfo(compRes.data);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const updateLine = (i: number, field: string, value: string) => {
    const lines = [...form.lines];
    lines[i] = { ...lines[i], [field]: value };
    setForm({ ...form, lines });
  };

  const addLine = () => setForm({ ...form, lines: [...form.lines, { item_id: '', quantity: '1', unit_price: '0' }] });
  const removeLine = (i: number) => { if (form.lines.length > 1) setForm({ ...form, lines: form.lines.filter((_, idx) => idx !== i) }) };

  const subtotal = form.lines.reduce((s, l) => s + ((parseFloat(l.quantity) || 0) * (parseFloat(l.unit_price) || 0)), 0);
  const total = subtotal;

  const handleSave = async () => {
    if (!form.customer_id || form.lines.some((l) => !l.item_id)) {
      alert('يجب اختيار العميل والأصناف');
      return;
    }

    const invoiceNumber = generateDocNumber('INV');
    const { data: invData, error: invError } = await supabase
      .from('sales_invoices')
      .insert({
        invoice_number: invoiceNumber,
        invoice_date: form.invoice_date,
        customer_id: form.customer_id,
        project_id: form.project_id || null,
        subtotal, discount: 0, tax: 0, total,
        paid_amount: 0, status: 'posted',
        notes: form.notes || null,
        created_by: user?.id,
      }).select().single();

    if (invError || !invData) { alert('خطأ: ' + invError?.message); return; }

    const lines = form.lines.map((l) => {
      const item = items.find((i) => i.id === l.item_id);
      return {
        sales_invoice_id: invData.id,
        item_id: l.item_id,
        quantity: parseFloat(l.quantity) || 0,
        unit_price: parseFloat(l.unit_price) || 0,
        unit_cost: item?.current_cost || 0,
        total_price: (parseFloat(l.quantity) || 0) * (parseFloat(l.unit_price) || 0),
        total_cost: (parseFloat(l.quantity) || 0) * (item?.current_cost || 0),
      };
    });

    const { error: linesError } = await supabase.from('sales_invoice_items').insert(lines);
    if (linesError) { alert('خطأ في الأصناف: ' + linesError.message); return; }

    for (const l of lines) {
      const item = items.find((i) => i.id === l.item_id);
      if (item) {
        await supabase.from('stock_movements').insert({
          item_id: l.item_id,
          movement_type: 'sale',
          quantity: -l.quantity,
          unit_cost: l.unit_cost,
          total_cost: l.total_cost,
          source: 'sales',
          reference_id: invData.id,
          reference_number: invoiceNumber,
          date: new Date().toISOString(),
          notes: `بيع - فاتورة ${invoiceNumber}`,
        });
        await supabase.from('items').update({
          current_stock: item.current_stock - l.quantity,
          updated_at: new Date().toISOString(),
        }).eq('id', l.item_id);
      }
    }

    const customer = customers.find((c) => c.id === form.customer_id);
    const revenueAccount = items[0]?.revenue_account_id;
    const inventoryAccount = items[0]?.inventory_account_id;
    const costAccount = items[0]?.cost_account_id;

    if (customer?.account_id && revenueAccount) {
      const { data: jeData } = await supabase.from('journal_entries').insert({
        entry_number: generateDocNumber('JV'),
        entry_date: form.invoice_date,
        reference: invoiceNumber,
        description: `فاتورة بيع رقم ${invoiceNumber}`,
        total_debit: total, total_credit: total,
        status: 'posted', source: 'sales',
        created_by: user?.id,
      }).select().single();

      if (jeData) {
        await supabase.from('journal_lines').insert([
          { journal_entry_id: jeData.id, account_id: customer.account_id, debit: total, credit: 0, description: `فاتورة بيع ${invoiceNumber}` },
          { journal_entry_id: jeData.id, account_id: revenueAccount, debit: 0, credit: total, description: `إيراد بيع ${invoiceNumber}` },
        ]);

        const totalCost = lines.reduce((s, l) => s + l.total_cost, 0);
        if (totalCost > 0 && inventoryAccount && costAccount) {
          const { data: cogsJe } = await supabase.from('journal_entries').insert({
            entry_number: generateDocNumber('JV'),
            entry_date: form.invoice_date,
            reference: invoiceNumber,
            description: `تكلفة بضاعة مباعة - ${invoiceNumber}`,
            total_debit: totalCost, total_credit: totalCost,
            status: 'posted', source: 'sales_cogs',
            created_by: user?.id,
          }).select().single();

          if (cogsJe) {
            await supabase.from('journal_lines').insert([
              { journal_entry_id: cogsJe.id, account_id: costAccount, debit: totalCost, credit: 0, description: `تكلفة ${invoiceNumber}` },
              { journal_entry_id: cogsJe.id, account_id: inventoryAccount, debit: 0, credit: totalCost, description: `مخزون منصرف ${invoiceNumber}` },
            ]);
          }
        }
      }
    }

    await logActivity(user?.id || null, user?.full_name || null, `إنشاء فاتورة بيع ${invoiceNumber}`, 'sales');
    setShowModal(false);
    setForm({ invoice_date: todayISO(), customer_id: '', project_id: '', notes: '', lines: [{ item_id: '', quantity: '1', unit_price: '0' }] });
    loadData();
  };

  const viewDetails = async (inv: SalesInvoice) => {
    setViewInvoice(inv);
    const { data: items } = await supabase.from('sales_invoice_items').select('*').eq('sales_invoice_id', inv.id);
    if (items) setViewItems(items as SalesInvoiceItem[]);
    const cust = customers.find((c) => c.id === inv.customer_id);
    setViewCustomer(cust || null);
  };

  const handleDelete = async (inv: SalesInvoice) => {
    if (!confirm(`حذف فاتورة ${inv.invoice_number}؟ سيتم حذف القيود المرتبطة أيضاً.`)) return;
    // Delete journal entries linked to this invoice
    if (inv.journal_entry_id) {
      await supabase.from('journal_entries').delete().eq('id', inv.journal_entry_id);
    }
    await supabase.from('sales_invoices').delete().eq('id', inv.id);
    await logActivity(user?.id || null, user?.full_name || null, `حذف فاتورة بيع ${inv.invoice_number}`, 'sales');
    loadData();
  };

  if (loading) return <Spinner />;

  return (
    <div dir="rtl">
      <PageHeader
        title="فواتير البيع"
        subtitle="فواتير مرتبطة بالمخزن والحسابات وتكلفة المبيعات"
        actions={canEdit && <Button onClick={() => setShowModal(true)}><Plus className="w-4 h-4" /> فاتورة جديدة</Button>}
      />

      <Card className="p-4 mb-4 no-print">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم الفاتورة، العميل..."
            className="w-full pr-11 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {invoices.length === 0 ? (
          <EmptyState icon={FileText} title="لا توجد فواتير" subtitle="ابدأ بإنشاء فاتورة بيع جديدة" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">رقم الفاتورة</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">التاريخ</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">العميل</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600">الإجمالي</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {invoices.filter((inv) => {
                  if (!search) return true;
                  const s = search.toLowerCase();
                  const cust = customers.find((c) => c.id === inv.customer_id);
                  return inv.invoice_number?.toLowerCase().includes(s) || (cust?.name || '').toLowerCase().includes(s);
                }).map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 text-sm font-medium text-slate-700 font-num">{inv.invoice_number}</td>
                    <td className="px-4 py-3 text-sm text-slate-600 font-num">{formatDate(inv.invoice_date)}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">
                      {customers.find((c) => c.id === inv.customer_id)?.name || '-'}
                    </td>
                    <td className="px-4 py-3 text-sm font-bold text-slate-800 font-num">{formatCurrency(inv.total)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => viewDetails(inv)} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg">
                          <Eye className="w-4 h-4" />
                        </button>
                        <button onClick={() => { viewDetails(inv); setTimeout(() => window.print(), 500); }} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg">
                          <Printer className="w-4 h-4" />
                        </button>
                        {canDelete('sales') && (
                          <button onClick={() => handleDelete(inv)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg">
                            <Trash2 className="w-4 h-4" />
                          </button>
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
      <Modal open={showModal} onClose={() => setShowModal(false)} title="فاتورة بيع جديدة" size="xl">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input label="التاريخ" type="date" value={form.invoice_date} onChange={(v) => setForm({ ...form, invoice_date: v })} required />
            <Select label="العميل" value={form.customer_id} onChange={(v) => setForm({ ...form, customer_id: v })}
              options={customers.map((c) => ({ value: c.id, label: c.name }))} placeholder="اختر عميل..." required />
          </div>
          <Select label="المشروع (اختياري)" value={form.project_id} onChange={(v) => setForm({ ...form, project_id: v })}
            options={projects.map((p) => ({ value: p.id, label: p.name }))} placeholder="بدون مشروع" />

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600">الصنف</th>
                  <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600 w-28">الكمية</th>
                  <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600 w-32">سعر الوحدة</th>
                  <th className="text-right px-3 py-2 text-xs font-semibold text-slate-600 w-32">الإجمالي</th>
                  <th className="w-10"></th>
                </tr>
              </thead>
              <tbody>
                {form.lines.map((line, i) => (
                  <tr key={i} className="border-t border-slate-50">
                    <td className="px-3 py-2">
                      <select value={line.item_id} onChange={(e) => updateLine(i, 'item_id', e.target.value)}
                        className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-1 focus:ring-amber-500">
                        <option value="">اختر صنف</option>
                        {items.map((it) => <option key={it.id} value={it.id}>{it.name} ({it.current_stock} {it.unit})</option>)}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input type="number" value={line.quantity} onChange={(e) => updateLine(i, 'quantity', e.target.value)}
                        className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-1 focus:ring-amber-500 font-num" />
                    </td>
                    <td className="px-3 py-2">
                      <input type="number" value={line.unit_price} onChange={(e) => updateLine(i, 'unit_price', e.target.value)}
                        className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-1 focus:ring-amber-500 font-num" />
                    </td>
                    <td className="px-3 py-2 text-sm font-medium text-slate-700 font-num">
                      {formatCurrency((parseFloat(line.quantity) || 0) * (parseFloat(line.unit_price) || 0))}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {form.lines.length > 1 && <button onClick={() => removeLine(i)} className="text-red-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 border-t-2 border-slate-200">
                <tr>
                  <td colSpan={3} className="px-3 py-2 text-sm font-bold text-slate-800">الإجمالي</td>
                  <td className="px-3 py-2 text-sm font-bold text-amber-700 font-num">{formatCurrency(total)}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <Button variant="secondary" size="sm" onClick={addLine}><Plus className="w-4 h-4" /> سطر جديد</Button>
          <TextArea label="ملاحظات" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowModal(false)}>إلغاء</Button>
            <Button onClick={handleSave}>حفظ الفاتورة</Button>
          </div>
        </div>
      </Modal>

      {/* View/Print Modal */}
      <Modal open={!!viewInvoice} onClose={() => setViewInvoice(null)} title={`فاتورة ${viewInvoice?.invoice_number || ''}`} size="lg">
        {viewInvoice && (
          <div className="space-y-4">
            <div className="print-area">
              <div className="print-only text-center mb-6 pb-4 border-b-2 border-slate-300">
                {companyInfo?.logo && <img src={companyInfo.logo} alt="logo" className="h-16 mx-auto mb-2 object-contain" style={{ maxWidth: '200px' }} />}
                <h1 className="text-2xl font-bold text-slate-800 font-heading">{companyInfo?.name_en || 'M.I. Metal Industries'}</h1>
                <p className="text-sm text-slate-600">{companyInfo?.name}</p>
                <p className="text-sm text-slate-600">{companyInfo?.address}</p>
                <p className="text-sm text-slate-600 font-num">{companyInfo?.phone}</p>
              </div>

              <div className="no-print flex items-center gap-2 mb-4">
                <h2 className="text-lg font-bold text-slate-800 font-heading">فاتورة بيع</h2>
                <Button variant="secondary" size="sm" onClick={() => window.print()}><Printer className="w-4 h-4" /> طباعة</Button>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-4 text-sm">
                <div>
                  <p className="text-slate-500">رقم الفاتورة:</p>
                  <p className="font-bold text-slate-800 font-num">{viewInvoice.invoice_number}</p>
                </div>
                <div>
                  <p className="text-slate-500">التاريخ:</p>
                  <p className="font-bold text-slate-800 font-num">{formatDate(viewInvoice.invoice_date)}</p>
                </div>
                <div>
                  <p className="text-slate-500">العميل:</p>
                  <p className="font-bold text-slate-800">{viewCustomer?.name || '-'}</p>
                  {viewCustomer?.phone && <p className="text-xs text-slate-500 font-num">{viewCustomer.phone}</p>}
                </div>
              </div>

              <table className="w-full border border-slate-200 rounded-xl overflow-hidden">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-slate-600">الصنف</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-slate-600">الكمية</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-slate-600">سعر الوحدة</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold text-slate-600">الإجمالي</th>
                  </tr>
                </thead>
                <tbody>
                  {viewItems.map((item) => {
                    const it = items.find((i) => i.id === item.item_id);
                    return (
                      <tr key={item.id} className="border-t border-slate-50">
                        <td className="px-4 py-2 text-sm text-slate-700">{it?.name || '-'}</td>
                        <td className="px-4 py-2 text-sm text-slate-600 font-num">{item.quantity} {it?.unit}</td>
                        <td className="px-4 py-2 text-sm text-slate-700 font-num">{formatCurrency(item.unit_price)}</td>
                        <td className="px-4 py-2 text-sm font-medium text-slate-700 font-num">{formatCurrency(item.total_price)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50 border-t-2 border-slate-200">
                  <tr>
                    <td colSpan={3} className="px-4 py-3 text-sm font-bold text-slate-800">الإجمالي النهائي</td>
                    <td className="px-4 py-3 text-lg font-bold text-amber-700 font-num">{formatCurrency(viewInvoice.total)}</td>
                  </tr>
                </tfoot>
              </table>

              {viewInvoice.notes && (
                <div className="mt-4 p-3 bg-slate-50 rounded-xl">
                  <p className="text-xs text-slate-500">ملاحظات:</p>
                  <p className="text-sm text-slate-700">{viewInvoice.notes}</p>
                </div>
              )}

              <div className="print-only mt-12 grid grid-cols-2 gap-8">
                <div className="text-center">
                  <div className="border-t border-slate-300 pt-2 text-sm text-slate-600">المحاسب</div>
                </div>
                <div className="text-center">
                  <div className="border-t border-slate-300 pt-2 text-sm text-slate-600">العميل</div>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
