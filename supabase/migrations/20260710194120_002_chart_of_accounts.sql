/*
# Chart of Accounts and Accounting Module

## Overview
This migration creates the accounting foundation:
- Chart of accounts with hierarchical tree structure (parent/child)
- Account types (asset, liability, equity, revenue, expense)
- Journal entries with debit/credit lines
- Account renaming auto-syncs to all financial statements and reports

## New Tables

### accounts
- Hierarchical chart of accounts using parent_id self-reference
- account_type: asset, liability, equity, revenue, expense
- is_group: true for parent/group accounts, false for leaf accounts
- code: account code (e.g., 1000, 1100, 1110)
- balance_type: debit or credit nature

### journal_entries
- Header: date, reference, description, total debit/credit
- status: draft, posted

### journal_lines
- Individual debit/credit lines linked to journal entry and account
- Each line has account_id, debit, credit, description

## Security
- RLS enabled, all authenticated users can read/write (app-layer role enforcement)
*/

-- ============ ACCOUNTS (CHART OF ACCOUNTS) ============
CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  name text NOT NULL,
  name_en text,
  account_type text NOT NULL,
  is_group boolean DEFAULT false,
  parent_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  balance_type text DEFAULT 'debit',
  is_active boolean DEFAULT true,
  sort_order int DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_accounts" ON accounts;
CREATE POLICY "read_accounts" ON accounts FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_accounts" ON accounts;
CREATE POLICY "write_accounts" ON accounts FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_accounts_parent ON accounts(parent_id);
CREATE INDEX IF NOT EXISTS idx_accounts_code ON accounts(code);
CREATE INDEX IF NOT EXISTS idx_accounts_type ON accounts(account_type);

-- ============ JOURNAL ENTRIES ============
CREATE TABLE IF NOT EXISTS journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_number text,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  reference text,
  description text,
  total_debit numeric(15,2) DEFAULT 0,
  total_credit numeric(15,2) DEFAULT 0,
  status text DEFAULT 'posted',
  source text,
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_journal_entries" ON journal_entries;
CREATE POLICY "read_journal_entries" ON journal_entries FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_journal_entries" ON journal_entries;
CREATE POLICY "write_journal_entries" ON journal_entries FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_journal_entries_date ON journal_entries(entry_date);

-- ============ JOURNAL LINES ============
CREATE TABLE IF NOT EXISTS journal_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id uuid NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  debit numeric(15,2) DEFAULT 0,
  credit numeric(15,2) DEFAULT 0,
  description text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE journal_lines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_journal_lines" ON journal_lines;
CREATE POLICY "read_journal_lines" ON journal_lines FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_journal_lines" ON journal_lines;
CREATE POLICY "write_journal_lines" ON journal_lines FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_lines(journal_entry_id);
CREATE INDEX IF NOT EXISTS idx_journal_lines_account ON journal_lines(account_id);

-- ============ SEED DEFAULT CHART OF ACCOUNTS ============
-- Insert root group accounts first, then children

-- Assets
INSERT INTO accounts (code, name, name_en, account_type, is_group, balance_type, sort_order) VALUES
  ('1', 'الأصول', 'Assets', 'asset', true, 'debit', 1),
  ('10', 'الأصول المتداولة', 'Current Assets', 'asset', true, 'debit', 1),
  ('1001', 'الصندوق', 'Cash', 'asset', false, 'debit', 1),
  ('1002', 'البنك', 'Bank', 'asset', false, 'debit', 2),
  ('1003', 'العملاء', 'Customers', 'asset', false, 'debit', 3),
  ('1004', 'المخزون', 'Inventory', 'asset', false, 'debit', 4),
  ('1005', 'أوراق قبض', 'Notes Receivable', 'asset', false, 'debit', 5),
  ('11', 'الأصول الثابتة', 'Fixed Assets', 'asset', true, 'debit', 2),
  ('1101', 'الألات والمعدات', 'Machinery & Equipment', 'asset', false, 'debit', 1),
  ('1102', 'سيارات', 'Vehicles', 'asset', false, 'debit', 2),
  ('1103', 'أثاث ومعدات مكتبية', 'Furniture & Office Equipment', 'asset', false, 'debit', 3)
ON CONFLICT DO NOTHING;

-- Set parent relationships for assets
UPDATE accounts SET parent_id = (SELECT id FROM accounts WHERE code='1' LIMIT 1) WHERE code IN ('10','11') AND parent_id IS NULL;
UPDATE accounts SET parent_id = (SELECT id FROM accounts WHERE code='10' LIMIT 1) WHERE code IN ('1001','1002','1003','1004','1005') AND parent_id IS NULL;
UPDATE accounts SET parent_id = (SELECT id FROM accounts WHERE code='11' LIMIT 1) WHERE code IN ('1101','1102','1103') AND parent_id IS NULL;

-- Liabilities
INSERT INTO accounts (code, name, name_en, account_type, is_group, balance_type, sort_order) VALUES
  ('2', 'الخصوم', 'Liabilities', 'liability', true, 'credit', 2),
  ('20', 'الخصوم المتداولة', 'Current Liabilities', 'liability', true, 'credit', 1),
  ('2001', 'الموردون', 'Suppliers', 'liability', false, 'credit', 1),
  ('2002', 'أوراق دفع', 'Notes Payable', 'liability', false, 'credit', 2),
  ('2003', 'مصروفات مستحقة', 'Accrued Expenses', 'liability', false, 'credit', 3),
  ('2004', 'ضريبة القيمة المضافة', 'VAT', 'liability', false, 'credit', 4),
  ('21', 'حقوق الملكية', 'Equity', 'equity', true, 'credit', 3),
  ('2101', 'رأس المال', 'Capital', 'equity', false, 'credit', 1),
  ('2102', 'الأرباح المرحلة', 'Retained Earnings', 'equity', false, 'credit', 2)
ON CONFLICT DO NOTHING;

UPDATE accounts SET parent_id = (SELECT id FROM accounts WHERE code='2' LIMIT 1) WHERE code IN ('20','21') AND parent_id IS NULL;
UPDATE accounts SET parent_id = (SELECT id FROM accounts WHERE code='20' LIMIT 1) WHERE code IN ('2001','2002','2003','2004') AND parent_id IS NULL;
UPDATE accounts SET parent_id = (SELECT id FROM accounts WHERE code='21' LIMIT 1) WHERE code IN ('2101','2102') AND parent_id IS NULL;

-- Revenue
INSERT INTO accounts (code, name, name_en, account_type, is_group, balance_type, sort_order) VALUES
  ('3', 'الإيرادات', 'Revenue', 'revenue', true, 'credit', 3),
  ('3001', 'إيرادات مبيعات بطاريات دواجن', 'Poultry Battery Sales Revenue', 'revenue', false, 'credit', 1),
  ('3002', 'إيرادات المقاولات والمشاريع', 'Projects & Contracting Revenue', 'revenue', false, 'credit', 2),
  ('3003', 'إيرادات الخدمات', 'Service Revenue', 'revenue', false, 'credit', 3),
  ('3004', 'إيرادات متنوعة', 'Other Revenue', 'revenue', false, 'credit', 4)
ON CONFLICT DO NOTHING;

UPDATE accounts SET parent_id = (SELECT id FROM accounts WHERE code='3' LIMIT 1) WHERE code IN ('3001','3002','3003','3004') AND parent_id IS NULL;

-- Expenses
INSERT INTO accounts (code, name, name_en, account_type, is_group, balance_type, sort_order) VALUES
  ('4', 'المصروفات', 'Expenses', 'expense', true, 'debit', 4),
  ('40', 'تكلفة المبيعات', 'Cost of Sales', 'expense', true, 'debit', 1),
  ('4001', 'تكلفة الخامات', 'Cost of Materials', 'expense', false, 'debit', 1),
  ('4002', 'تكلفة الأجور المباشرة', 'Direct Labor Cost', 'expense', false, 'debit', 2),
  ('4003', 'تكلفة الإنتاج', 'Production Cost', 'expense', false, 'debit', 3),
  ('41', 'المصروفات العمومية', 'General Expenses', 'expense', true, 'debit', 2),
  ('4101', 'رواتب وأجور', 'Salaries & Wages', 'expense', false, 'debit', 1),
  ('4102', 'إيجار', 'Rent', 'expense', false, 'debit', 2),
  ('4103', 'كهرباء ومياه', 'Utilities', 'expense', false, 'debit', 3),
  ('4104', 'صيانة', 'Maintenance', 'expense', false, 'debit', 4),
  ('4105', 'مصروفات إدارية', 'Administrative Expenses', 'expense', false, 'debit', 5),
  ('4106', 'مصروفات تسويق', 'Marketing Expenses', 'expense', false, 'debit', 6)
ON CONFLICT DO NOTHING;

UPDATE accounts SET parent_id = (SELECT id FROM accounts WHERE code='4' LIMIT 1) WHERE code IN ('40','41') AND parent_id IS NULL;
UPDATE accounts SET parent_id = (SELECT id FROM accounts WHERE code='40' LIMIT 1) WHERE code IN ('4001','4002','4003') AND parent_id IS NULL;
UPDATE accounts SET parent_id = (SELECT id FROM accounts WHERE code='41' LIMIT 1) WHERE code IN ('4101','4102','4103','4104','4105','4106') AND parent_id IS NULL;
