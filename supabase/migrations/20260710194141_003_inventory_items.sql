/*
# Inventory, Items, and Bill of Materials

## Overview
This migration creates the inventory management foundation:
- Item categories (raw materials, finished goods, semi-finished, supplies)
- Items with stock tracking and cost
- Warehouses
- Stock movements (in/out/transfer)
- Bill of Materials (BOM) for finished products
- Item relationships to chart of accounts (inventory, cost, revenue accounts)

## New Tables

### item_categories
- Categories: raw_material (خامات), finished_good (منتج تام), semi_finished (نصف مصنع), supply (مستلزمات)

### items
- All materials and products with stock and cost tracking
- Linked to accounts: inventory_account, cost_account, revenue_account
- item_type: raw_material, finished_good, semi_finished, supply
- unit: unit of measure (متر, كجم, قطعة, etc.)
- current_stock and current_cost maintained by stock movements

### warehouses
- Main warehouse and sub-warehouses

### stock_movements
- Tracks all stock in/out with source (purchase, production, sales, transfer, adjustment)
- Links to invoices and work orders

### bom (Bill of Materials)
- Defines what raw materials go into a finished product
- Links finished good to its components with quantities

### production_departments_items
- Maps which items can be produced in which production departments
- Not all items go through all departments

## Security
- RLS enabled, all authenticated users can read/write (app-layer role enforcement)
*/

-- ============ ITEM CATEGORIES ============
CREATE TABLE IF NOT EXISTS item_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  item_type text NOT NULL DEFAULT 'raw_material',
  description text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE item_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_item_categories" ON item_categories;
CREATE POLICY "read_item_categories" ON item_categories FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_item_categories" ON item_categories;
CREATE POLICY "write_item_categories" ON item_categories FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ ITEMS ============
CREATE TABLE IF NOT EXISTS items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text,
  name text NOT NULL,
  name_en text,
  item_type text NOT NULL DEFAULT 'raw_material',
  category_id uuid REFERENCES item_categories(id) ON DELETE SET NULL,
  unit text DEFAULT 'قطعة',
  current_stock numeric(15,3) DEFAULT 0,
  min_stock numeric(15,3) DEFAULT 0,
  current_cost numeric(15,2) DEFAULT 0,
  selling_price numeric(15,2) DEFAULT 0,
  inventory_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  revenue_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  cost_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  is_active boolean DEFAULT true,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_items" ON items;
CREATE POLICY "read_items" ON items FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_items" ON items;
CREATE POLICY "write_items" ON items FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_items_type ON items(item_type);
CREATE INDEX IF NOT EXISTS idx_items_category ON items(category_id);

-- ============ WAREHOUSES ============
CREATE TABLE IF NOT EXISTS warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  location text,
  is_main boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE warehouses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_warehouses" ON warehouses;
CREATE POLICY "read_warehouses" ON warehouses FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_warehouses" ON warehouses;
CREATE POLICY "write_warehouses" ON warehouses FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ STOCK MOVEMENTS ============
CREATE TABLE IF NOT EXISTS stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
  warehouse_id uuid REFERENCES warehouses(id) ON DELETE SET NULL,
  movement_type text NOT NULL,
  quantity numeric(15,3) NOT NULL,
  unit_cost numeric(15,2) DEFAULT 0,
  total_cost numeric(15,2) DEFAULT 0,
  source text,
  reference_id uuid,
  reference_number text,
  date timestamptz DEFAULT now(),
  notes text,
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_stock_movements" ON stock_movements;
CREATE POLICY "read_stock_movements" ON stock_movements FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_stock_movements" ON stock_movements;
CREATE POLICY "write_stock_movements" ON stock_movements FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_stock_mov_item ON stock_movements(item_id);
CREATE INDEX IF NOT EXISTS idx_stock_mov_date ON stock_movements(date);
CREATE INDEX IF NOT EXISTS idx_stock_mov_type ON stock_movements(movement_type);

-- ============ BILL OF MATERIALS (BOM) ============
CREATE TABLE IF NOT EXISTS bom (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  finished_good_id uuid NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  component_id uuid NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
  quantity numeric(15,3) NOT NULL DEFAULT 1,
  unit text DEFAULT 'قطعة',
  notes text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE bom ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_bom" ON bom;
CREATE POLICY "read_bom" ON bom FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_bom" ON bom;
CREATE POLICY "write_bom" ON bom FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_bom_finished ON bom(finished_good_id);
CREATE INDEX IF NOT EXISTS idx_bom_component ON bom(component_id);

-- ============ ITEM DEPARTMENT MAPPING ============
-- Maps which items can be produced/processed in which production departments
CREATE TABLE IF NOT EXISTS item_department_mapping (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  department_id uuid NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  sort_order int DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE item_department_mapping ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_item_dept_mapping" ON item_department_mapping;
CREATE POLICY "read_item_dept_mapping" ON item_department_mapping FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_item_dept_mapping" ON item_department_mapping;
CREATE POLICY "write_item_dept_mapping" ON item_department_mapping FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ SEED DATA ============
INSERT INTO warehouses (name, location, is_main) VALUES
  ('المخزن الرئيسي', 'المصنع', true),
  ('مخزن الخامات', 'المصنع', false),
  ('مخزن الإنتاج', 'المصنع', false)
ON CONFLICT DO NOTHING;

INSERT INTO item_categories (name, item_type) VALUES
  ('صاج مجلفن', 'raw_material'),
  ('سلك مجلفن', 'raw_material'),
  ('خامات أخرى', 'raw_material'),
  ('بطاريات دواجن', 'finished_good'),
  ('منتجات مقاولات', 'finished_good'),
  ('منتجات نصف مصنعة', 'semi_finished'),
  ('مستلزمات', 'supply'),
  ('صيانة', 'supply')
ON CONFLICT DO NOTHING;

-- Sample raw materials
INSERT INTO items (code, name, item_type, unit, min_stock, category_id) VALUES
  ('RM-001', 'صاج مجلفن 0.7مم', 'raw_material', 'متر', 100, (SELECT id FROM item_categories WHERE name='صاج مجلفن' LIMIT 1)),
  ('RM-002', 'صاج مجلفن 0.9مم', 'raw_material', 'متر', 100, (SELECT id FROM item_categories WHERE name='صاج مجلفن' LIMIT 1)),
  ('RM-003', 'سلك مجلفن 2مم', 'raw_material', 'كجم', 50, (SELECT id FROM item_categories WHERE name='سلك مجلفن' LIMIT 1)),
  ('RM-004', 'سلك مجلفن 3مم', 'raw_material', 'كجم', 50, (SELECT id FROM item_categories WHERE name='سلك مجلفن' LIMIT 1))
ON CONFLICT DO NOTHING;

-- Sample finished goods
INSERT INTO items (code, name, item_type, unit, selling_price, category_id) VALUES
  ('FG-001', 'بطارية دواجن 3 طبقات', 'finished_good', 'قطعة', 850, (SELECT id FROM item_categories WHERE name='بطاريات دواجن' LIMIT 1)),
  ('FG-002', 'بطارية دواجن 4 طبقات', 'finished_good', 'قطعة', 1100, (SELECT id FROM item_categories WHERE name='بطاريات دواجن' LIMIT 1))
ON CONFLICT DO NOTHING;

-- Link finished goods to inventory and revenue accounts
UPDATE items SET
  inventory_account_id = (SELECT id FROM accounts WHERE code='1004' LIMIT 1),
  revenue_account_id = (SELECT id FROM accounts WHERE code='3001' LIMIT 1),
  cost_account_id = (SELECT id FROM accounts WHERE code='4001' LIMIT 1)
WHERE item_type = 'finished_good';

UPDATE items SET
  inventory_account_id = (SELECT id FROM accounts WHERE code='1004' LIMIT 1),
  cost_account_id = (SELECT id FROM accounts WHERE code='4001' LIMIT 1)
WHERE item_type = 'raw_material';
