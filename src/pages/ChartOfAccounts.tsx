import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Card, Button, Input, Select, Modal, Badge } from '../components/ui';
import type { Account, AccountType } from '../types';
import {
  Plus, Edit2, Trash2, ChevronRight, ChevronDown, BookOpen,
  Folder, FileText, Search,
} from 'lucide-react';

const accountTypeLabels: Record<AccountType, string> = {
  asset: 'أصول',
  liability: 'خصوم',
  equity: 'حقوق ملكية',
  revenue: 'إيرادات',
  expense: 'مصروفات',
};

const accountTypeColors: Record<AccountType, string> = {
  asset: 'text-blue-600',
  liability: 'text-red-600',
  equity: 'text-purple-600',
  revenue: 'text-emerald-600',
  expense: 'text-orange-600',
};

export default function ChartOfAccounts() {
  const { canEdit } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editAccount, setEditAccount] = useState<Account | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    name_en: '',
    account_type: 'asset' as AccountType,
    is_group: false,
    parent_id: '',
    balance_type: 'debit',
  });

  const loadAccounts = useCallback(async () => {
    const { data, error } = await supabase
      .from('accounts')
      .select('*')
      .order('sort_order')
      .order('code');
    if (!error && data) {
      setAccounts(data as Account[]);
      // Auto-expand root accounts
      const roots = (data as Account[]).filter((a) => !a.parent_id).map((a) => a.id);
      setExpanded(new Set(roots));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const buildTree = (parentId: string | null): Account[] => {
    return accounts
      .filter((a) => a.parent_id === parentId)
      .sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code));
  };

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const hasChildren = (id: string): boolean => accounts.some((a) => a.parent_id === id);

  const filterAccounts = (parentId: string | null): Account[] => {
    let tree = buildTree(parentId);
    if (search.trim()) {
      const q = search.trim();
      const matching = accounts.filter(
        (a) => a.name.includes(q) || a.code.includes(q) || (a.name_en || '').includes(q)
      );
      const result: Account[] = [];
      const addWithParents = (acc: Account) => {
        if (acc.parent_id) {
          const parent = accounts.find((a) => a.id === acc.parent_id);
          if (parent) addWithParents(parent);
        }
        if (!result.find((r) => r.id === acc.id)) result.push(acc);
      };
      matching.forEach(addWithParents);
      return result
        .filter((a) => a.parent_id === parentId)
        .sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code));
    }
    return tree;
  };

  const openAdd = (parentId: string = '') => {
    setEditAccount(null);
    setForm({
      code: '',
      name: '',
      name_en: '',
      account_type: 'asset',
      is_group: false,
      parent_id: parentId,
      balance_type: 'debit',
    });
    setShowModal(true);
  };

  const openEdit = (account: Account) => {
    setEditAccount(account);
    setForm({
      code: account.code,
      name: account.name,
      name_en: account.name_en || '',
      account_type: account.account_type,
      is_group: account.is_group,
      parent_id: account.parent_id || '',
      balance_type: account.balance_type,
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.code || !form.name) return;

    if (editAccount) {
      // When renaming an account, it auto-syncs everywhere because all journal lines
      // reference the account by id, and reports display the current name from accounts table
      const { error } = await supabase
        .from('accounts')
        .update({
          code: form.code,
          name: form.name,
          name_en: form.name_en || null,
          account_type: form.account_type,
          is_group: form.is_group,
          parent_id: form.parent_id || null,
          balance_type: form.balance_type,
          updated_at: new Date().toISOString(),
        })
        .eq('id', editAccount.id);
      if (error) {
        alert('خطأ في التعديل: ' + error.message);
        return;
      }
    } else {
      const { error } = await supabase.from('accounts').insert({
        code: form.code,
        name: form.name,
        name_en: form.name_en || null,
        account_type: form.account_type,
        is_group: form.is_group,
        parent_id: form.parent_id || null,
        balance_type: form.balance_type,
        is_active: true,
      });
      if (error) {
        alert('خطأ في الإضافة: ' + error.message);
        return;
      }
    }

    setShowModal(false);
    loadAccounts();
  };

  const handleDelete = async (account: Account) => {
    return;
    const children = accounts.filter((a) => a.parent_id === account.id);
    if (children.length > 0) {
      alert('لا يمكن حذف حساب له حسابات فرعية. احذف الحسابات الفرعية أولاً');
      return;
    }
    if (!confirm(`هل أنت متأكد من حذف حساب "${account.name}"؟`)) return;

    const { error } = await supabase.from('accounts').delete().eq('id', account.id);
    if (error) {
      alert('لا يمكن حذف هذا الحساب لوجود قيود مرتبطة به');
      return;
    }
    loadAccounts();
  };

  const renderTree = (parentId: string | null, level: number = 0): React.ReactNode => {
    const items = filterAccounts(parentId);
    return items.map((account) => {
      const isExpanded = expanded.has(account.id);
      const hasKids = hasChildren(account.id);
      return (
        <div key={account.id}>
          <div
            className={`flex items-center gap-2 py-2.5 px-3 hover:bg-slate-50 rounded-xl transition-colors ${level === 0 ? 'border-b border-slate-100' : ''}`}
            style={{ paddingRight: `${level * 24 + 12}px` }}
          >
            <button
              onClick={() => hasKids && toggleExpand(account.id)}
              className={`w-6 h-6 flex items-center justify-center shrink-0 ${hasKids ? 'text-slate-500 hover:bg-slate-200 rounded' : 'invisible'}`}
            >
              {hasKids && (isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />)}
            </button>

            {account.is_group ? (
              <Folder className={`w-5 h-5 shrink-0 ${accountTypeColors[account.account_type]}`} />
            ) : (
              <FileText className="w-5 h-5 shrink-0 text-slate-400" />
            )}

            <span className={`text-sm font-medium ${account.is_group ? 'font-bold text-slate-800' : 'text-slate-600'}`}>
              {account.code} - {account.name}
            </span>
            {account.name_en && <span className="text-xs text-slate-400">({account.name_en})</span>}

            <Badge variant="info" >
              {accountTypeLabels[account.account_type]}
            </Badge>

            {canEdit && (
              <div className="flex items-center gap-1 mr-auto">
                <button
                  onClick={() => openEdit(account)}
                  className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => openAdd(account.id)}
                  className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                  title="إضافة حساب فرعي"
                >
                  <Plus className="w-4 h-4" />
                </button>
                {(
                  <button
                    onClick={() => handleDelete(account)}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>
          {isExpanded && hasKids && renderTree(account.id, level + 1)}
        </div>
      );
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="w-8 h-8 border-4 border-amber-200 border-t-amber-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div dir="rtl">
      <PageHeader
        title="شجرة الحسابات"
        subtitle="الدليل المحاسبي - تعديل أسماء الحسابات ينعكس تلقائياً على كل القوائم المالية"
        actions={
          canEdit && (
            <Button onClick={() => openAdd()}>
              <Plus className="w-4 h-4" />
              إضافة حساب
            </Button>
          )
        }
      />

      <Card className="p-4 mb-4">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو الكود..."
            className="w-full pr-11 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 focus:border-transparent outline-none"
          />
        </div>
      </Card>

      <Card className="p-4">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
          <BookOpen className="w-5 h-5 text-amber-600" />
          <h2 className="text-lg font-bold text-slate-800">الدليل المحاسبي</h2>
        </div>
        <div className="space-y-0.5">
          {renderTree(null)}
        </div>
      </Card>

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editAccount ? 'تعديل حساب' : 'إضافة حساب جديد'}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input label="كود الحساب" value={form.code} onChange={(v) => setForm({ ...form, code: v })} required placeholder="مثال: 1001" />
            <Input label="الاسم بالإنجليزية" value={form.name_en} onChange={(v) => setForm({ ...form, name_en: v })} placeholder="English name" />
          </div>
          <Input label="اسم الحساب" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required placeholder="اسم الحساب بالعربية" />

          <div className="grid grid-cols-2 gap-4">
            <Select
              label="نوع الحساب"
              value={form.account_type}
              onChange={(v) => setForm({ ...form, account_type: v as AccountType })}
              options={[
                { value: 'asset', label: 'أصول' },
                { value: 'liability', label: 'خصوم' },
                { value: 'equity', label: 'حقوق ملكية' },
                { value: 'revenue', label: 'إيرادات' },
                { value: 'expense', label: 'مصروفات' },
              ]}
              required
            />
            <Select
              label="طبيعة الحساب"
              value={form.balance_type}
              onChange={(v) => setForm({ ...form, balance_type: v })}
              options={[
                { value: 'debit', label: 'مدين' },
                { value: 'credit', label: 'دائن' },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Select
              label="الحساب الأب"
              value={form.parent_id}
              onChange={(v) => setForm({ ...form, parent_id: v })}
              options={accounts
                .filter((a) => a.is_group && a.id !== editAccount?.id)
                .map((a) => ({ value: a.id, label: `${a.code} - ${a.name}` }))}
              placeholder="حساب رئيسي (بدون أب)"
            />
            <div className="flex items-end">
              <label className="flex items-center gap-2 cursor-pointer pb-2.5">
                <input
                  type="checkbox"
                  checked={form.is_group}
                  onChange={(e) => setForm({ ...form, is_group: e.target.checked })}
                  className="w-5 h-5 rounded accent-amber-600"
                />
                <span className="text-sm font-medium text-slate-700">حساب مجموعة (رئيسي)</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button variant="secondary" onClick={() => setShowModal(false)}>إلغاء</Button>
            <Button onClick={handleSave}>{editAccount ? 'حفظ التعديل' : 'إضافة'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
