/*
# Sales, Purchases, Production, and HR

## Overview
This migration creates the remaining core modules:
- Customers and Suppliers
- Sales invoices (linked to inventory and cost accounts)
- Purchase invoices (linked to inventory and stock)
- Production work orders (with BOM consumption, department routing, cost tracking)
- Production order requirements (project needs)
- Employees and payroll
- Projects (for contracting revenue)

## New Tables

### customers
- Customer master data with receivables account link

### suppliers
- Supplier master data with payables account link

### sales_invoices / sales_invoice_items
- Sales invoices with line items linked to items (inventory)
- Auto-creates journal entry for revenue + receivable + cost of goods sold
- status: draft, posted, paid

### purchase_invoices / purchase_invoice_items
- Purchase invoices with line items linked to items (inventory)
- Auto-creates stock movements and journal entry
- status: draft, posted, paid

### projects
- Contracting/service projects with their requirements

### production_orders
- Work orders for internal production
- Links to finished good, BOM, project requirements
- Routes through departments (laser, bending, wire, turning, assembly)
- Tracks produced quantity, consumed materials, costs

### production_order_items (BOM consumption per order)
- Which raw materials were consumed for this production order

### production_order_routing (department steps)
- Which departments process this order, in what order, with status

### project_requirements
- What a project needs from production (links project to production orders)

### purchase_requests
- What the warehouse requests purchasing to buy (links to purchase invoices)

### employees
- Employee master data with department, salary, hire date

### payroll
- Monthly payroll records per employee

## Security
- RLS enabled on all tables, anon+authenticated can read/write (app-layer role enforcement)
*/

-- ============ CUSTOMERS ============
CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  name_en text,
  phone text,
  email text,
  address text,
  tax_number text,
  account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  opening_balance numeric(15,2) DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_customers" ON customers;
CREATE POLICY "read_customers" ON customers FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_customers" ON customers;
CREATE POLICY "write_customers" ON customers FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ SUPPLIERS ============
CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  name_en text,
  phone text,
  email text,
  address text,
  tax_number text,
  account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  opening_balance numeric(15,2) DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_suppliers" ON suppliers;
CREATE POLICY "read_suppliers" ON suppliers FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_suppliers" ON suppliers;
CREATE POLICY "write_suppliers" ON suppliers FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ SALES INVOICES ============
CREATE TABLE IF NOT EXISTS sales_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text,
  invoice_date date NOT NULL DEFAULT CURRENT_DATE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  project_id uuid,
  subtotal numeric(15,2) DEFAULT 0,
  discount numeric(15,2) DEFAULT 0,
  tax numeric(15,2) DEFAULT 0,
  total numeric(15,2) DEFAULT 0,
  paid_amount numeric(15,2) DEFAULT 0,
  status text DEFAULT 'posted',
  notes text,
  journal_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE sales_invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_sales_invoices" ON sales_invoices;
CREATE POLICY "read_sales_invoices" ON sales_invoices FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_sales_invoices" ON sales_invoices;
CREATE POLICY "write_sales_invoices" ON sales_invoices FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_sales_inv_date ON sales_invoices(invoice_date);
CREATE INDEX IF NOT EXISTS idx_sales_inv_customer ON sales_invoices(customer_id);

-- ============ SALES INVOICE ITEMS ============
CREATE TABLE IF NOT EXISTS sales_invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sales_invoice_id uuid NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
  quantity numeric(15,3) NOT NULL,
  unit_price numeric(15,2) NOT NULL,
  unit_cost numeric(15,2) DEFAULT 0,
  total_price numeric(15,2) NOT NULL,
  total_cost numeric(15,2) DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE sales_invoice_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_sales_invoice_items" ON sales_invoice_items;
CREATE POLICY "read_sales_invoice_items" ON sales_invoice_items FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_sales_invoice_items" ON sales_invoice_items;
CREATE POLICY "write_sales_invoice_items" ON sales_invoice_items FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_sales_items_inv ON sales_invoice_items(sales_invoice_id);

-- ============ PURCHASE INVOICES ============
CREATE TABLE IF NOT EXISTS purchase_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text,
  invoice_date date NOT NULL DEFAULT CURRENT_DATE,
  supplier_id uuid NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  subtotal numeric(15,2) DEFAULT 0,
  discount numeric(15,2) DEFAULT 0,
  tax numeric(15,2) DEFAULT 0,
  total numeric(15,2) DEFAULT 0,
  paid_amount numeric(15,2) DEFAULT 0,
  status text DEFAULT 'posted',
  notes text,
  journal_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE purchase_invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_purchase_invoices" ON purchase_invoices;
CREATE POLICY "read_purchase_invoices" ON purchase_invoices FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_purchase_invoices" ON purchase_invoices;
CREATE POLICY "write_purchase_invoices" ON purchase_invoices FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_purch_inv_date ON purchase_invoices(invoice_date);
CREATE INDEX IF NOT EXISTS idx_purch_inv_supplier ON purchase_invoices(supplier_id);

-- ============ PURCHASE INVOICE ITEMS ============
CREATE TABLE IF NOT EXISTS purchase_invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_invoice_id uuid NOT NULL REFERENCES purchase_invoices(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
  quantity numeric(15,3) NOT NULL,
  unit_cost numeric(15,2) NOT NULL,
  total_cost numeric(15,2) NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE purchase_invoice_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_purchase_invoice_items" ON purchase_invoice_items;
CREATE POLICY "read_purchase_invoice_items" ON purchase_invoice_items FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_purchase_invoice_items" ON purchase_invoice_items;
CREATE POLICY "write_purchase_invoice_items" ON purchase_invoice_items FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_purch_items_inv ON purchase_invoice_items(purchase_invoice_id);

-- ============ PROJECTS ============
CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  start_date date,
  end_date date,
  contract_value numeric(15,2) DEFAULT 0,
  status text DEFAULT 'active',
  description text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_projects" ON projects;
CREATE POLICY "read_projects" ON projects FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_projects" ON projects;
CREATE POLICY "write_projects" ON projects FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ PROJECT REQUIREMENTS ============
CREATE TABLE IF NOT EXISTS project_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
  quantity_needed numeric(15,3) NOT NULL,
  quantity_produced numeric(15,3) DEFAULT 0,
  quantity_delivered numeric(15,3) DEFAULT 0,
  status text DEFAULT 'pending',
  notes text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE project_requirements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_project_req" ON project_requirements;
CREATE POLICY "read_project_req" ON project_requirements FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_project_req" ON project_requirements;
CREATE POLICY "write_project_req" ON project_requirements FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ PRODUCTION ORDERS (WORK ORDERS) ============
CREATE TABLE IF NOT EXISTS production_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text,
  order_date date NOT NULL DEFAULT CURRENT_DATE,
  finished_good_id uuid NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  project_requirement_id uuid REFERENCES project_requirements(id) ON DELETE SET NULL,
  quantity_ordered numeric(15,3) NOT NULL,
  quantity_produced numeric(15,3) DEFAULT 0,
  quantity_rejected numeric(15,3) DEFAULT 0,
  status text DEFAULT 'pending',
  total_material_cost numeric(15,2) DEFAULT 0,
  total_labor_cost numeric(15,2) DEFAULT 0,
  total_overhead_cost numeric(15,2) DEFAULT 0,
  total_cost numeric(15,2) DEFAULT 0,
  unit_cost numeric(15,2) DEFAULT 0,
  notes text,
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE production_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_production_orders" ON production_orders;
CREATE POLICY "read_production_orders" ON production_orders FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_production_orders" ON production_orders;
CREATE POLICY "write_production_orders" ON production_orders FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_prod_orders_date ON production_orders(order_date);
CREATE INDEX IF NOT EXISTS idx_prod_orders_status ON production_orders(status);

-- ============ PRODUCTION ORDER ITEMS (MATERIAL CONSUMPTION) ============
CREATE TABLE IF NOT EXISTS production_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  production_order_id uuid NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
  quantity_required numeric(15,3) NOT NULL,
  quantity_consumed numeric(15,3) DEFAULT 0,
  unit_cost numeric(15,2) DEFAULT 0,
  total_cost numeric(15,2) DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE production_order_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_prod_order_items" ON production_order_items;
CREATE POLICY "read_prod_order_items" ON production_order_items FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_prod_order_items" ON production_order_items;
CREATE POLICY "write_prod_order_items" ON production_order_items FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ PRODUCTION ORDER ROUTING (DEPARTMENT STEPS) ============
CREATE TABLE IF NOT EXISTS production_order_routing (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  production_order_id uuid NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  department_id uuid NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  sort_order int DEFAULT 0,
  status text DEFAULT 'pending',
  started_at timestamptz,
  completed_at timestamptz,
  notes text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE production_order_routing ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_prod_routing" ON production_order_routing;
CREATE POLICY "read_prod_routing" ON production_order_routing FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_prod_routing" ON production_order_routing;
CREATE POLICY "write_prod_routing" ON production_order_routing FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ PURCHASE REQUESTS ============
CREATE TABLE IF NOT EXISTS purchase_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number text,
  request_date date NOT NULL DEFAULT CURRENT_DATE,
  item_id uuid NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
  quantity_requested numeric(15,3) NOT NULL,
  quantity_purchased numeric(15,3) DEFAULT 0,
  status text DEFAULT 'pending',
  notes text,
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE purchase_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_purchase_requests" ON purchase_requests;
CREATE POLICY "read_purchase_requests" ON purchase_requests FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_purchase_requests" ON purchase_requests;
CREATE POLICY "write_purchase_requests" ON purchase_requests FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ EMPLOYEES ============
CREATE TABLE IF NOT EXISTS employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  national_id text,
  phone text,
  address text,
  department_id uuid REFERENCES departments(id) ON DELETE SET NULL,
  job_title text,
  hire_date date,
  base_salary numeric(15,2) DEFAULT 0,
  allowances numeric(15,2) DEFAULT 0,
  insurance numeric(15,2) DEFAULT 0,
  status text DEFAULT 'active',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_employees" ON employees;
CREATE POLICY "read_employees" ON employees FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_employees" ON employees;
CREATE POLICY "write_employees" ON employees FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ PAYROLL ============
CREATE TABLE IF NOT EXISTS payroll (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  month int NOT NULL,
  year int NOT NULL,
  base_salary numeric(15,2) DEFAULT 0,
  allowances numeric(15,2) DEFAULT 0,
  deductions numeric(15,2) DEFAULT 0,
  insurance numeric(15,2) DEFAULT 0,
  tax numeric(15,2) DEFAULT 0,
  net_salary numeric(15,2) DEFAULT 0,
  status text DEFAULT 'pending',
  notes text,
  journal_entry_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE payroll ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read_payroll" ON payroll;
CREATE POLICY "read_payroll" ON payroll FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "write_payroll" ON payroll;
CREATE POLICY "write_payroll" ON payroll FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_payroll_emp ON payroll(employee_id);
CREATE INDEX IF NOT EXISTS idx_payroll_period ON payroll(month, year);
