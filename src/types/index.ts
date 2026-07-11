export type UserRole = 'owner' | 'admin' | 'user';

export interface AppUser {
  id: string;
  username: string;
  password_hash?: string;
  full_name: string;
  role: UserRole;
  department_id: string | null;
  is_active: boolean;
  is_protected: boolean;
  created_at: string;
  updated_at?: string;
}

export interface UserPermission {
  id: string;
  user_id: string;
  module: string;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
}

export interface Department {
  id: string;
  name: string;
  name_en: string | null;
  type: string;
  description: string | null;
  sort_order: number;
}

export interface CompanySettings {
  id: string;
  name: string;
  name_en: string | null;
  logo: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  tax_number: string | null;
  commercial_register: string | null;
  currency: string;
  brand_color: string | null;
}

export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export interface Account {
  id: string;
  code: string;
  name: string;
  name_en: string | null;
  account_type: AccountType;
  is_group: boolean;
  parent_id: string | null;
  balance_type: string;
  is_active: boolean;
  sort_order: number;
}

export interface JournalEntry {
  id: string;
  entry_number: string | null;
  entry_date: string;
  reference: string | null;
  description: string | null;
  total_debit: number;
  total_credit: number;
  status: string;
  source: string | null;
  created_by: string | null;
  created_at: string;
}

export interface JournalLine {
  id: string;
  journal_entry_id: string;
  account_id: string;
  debit: number;
  credit: number;
  description: string | null;
}

export type ItemType = 'raw_material' | 'finished_good' | 'semi_finished' | 'supply';

export interface ItemCategory {
  id: string;
  name: string;
  item_type: ItemType;
  description: string | null;
}

export interface Item {
  id: string;
  code: string | null;
  name: string;
  name_en: string | null;
  item_type: ItemType;
  category_id: string | null;
  unit: string;
  current_stock: number;
  min_stock: number;
  current_cost: number;
  selling_price: number;
  inventory_account_id: string | null;
  revenue_account_id: string | null;
  cost_account_id: string | null;
  is_active: boolean;
  notes: string | null;
}

export interface Warehouse {
  id: string;
  name: string;
  location: string | null;
  is_main: boolean;
}

export interface StockMovement {
  id: string;
  item_id: string;
  warehouse_id: string | null;
  movement_type: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  source: string | null;
  reference_id: string | null;
  reference_number: string | null;
  date: string;
  notes: string | null;
}

export interface Bom {
  id: string;
  finished_good_id: string;
  component_id: string;
  quantity: number;
  unit: string;
  notes: string | null;
}

export interface Customer {
  id: string;
  name: string;
  name_en: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  tax_number: string | null;
  account_id: string | null;
  opening_balance: number;
}

export interface Supplier {
  id: string;
  name: string;
  name_en: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  tax_number: string | null;
  account_id: string | null;
  opening_balance: number;
}

export interface SalesInvoice {
  id: string;
  invoice_number: string | null;
  invoice_date: string;
  customer_id: string;
  project_id: string | null;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paid_amount: number;
  status: string;
  notes: string | null;
  journal_entry_id: string | null;
  created_at: string;
}

export interface SalesInvoiceItem {
  id: string;
  sales_invoice_id: string;
  item_id: string;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  total_price: number;
  total_cost: number;
}

export interface PurchaseInvoice {
  id: string;
  invoice_number: string | null;
  invoice_date: string;
  supplier_id: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paid_amount: number;
  status: string;
  notes: string | null;
  journal_entry_id: string | null;
  created_at: string;
}

export interface PurchaseInvoiceItem {
  id: string;
  purchase_invoice_id: string;
  item_id: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
}

export interface Project {
  id: string;
  name: string;
  customer_id: string | null;
  start_date: string | null;
  end_date: string | null;
  contract_value: number;
  status: string;
  description: string | null;
}

export interface ProjectRequirement {
  id: string;
  project_id: string;
  item_id: string;
  quantity_needed: number;
  quantity_produced: number;
  quantity_delivered: number;
  status: string;
  notes: string | null;
}

export interface ProductionOrder {
  id: string;
  order_number: string | null;
  order_date: string;
  finished_good_id: string;
  project_id: string | null;
  project_requirement_id: string | null;
  quantity_ordered: number;
  quantity_produced: number;
  quantity_rejected: number;
  status: string;
  total_material_cost: number;
  total_labor_cost: number;
  total_overhead_cost: number;
  total_cost: number;
  unit_cost: number;
  notes: string | null;
  created_at: string;
}

export interface ProductionOrderItem {
  id: string;
  production_order_id: string;
  item_id: string;
  quantity_required: number;
  quantity_consumed: number;
  unit_cost: number;
  total_cost: number;
}

export interface ProductionOrderRouting {
  id: string;
  production_order_id: string;
  department_id: string;
  sort_order: number;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  notes: string | null;
}

export interface PurchaseRequest {
  id: string;
  request_number: string | null;
  request_date: string;
  item_id: string;
  quantity_requested: number;
  quantity_purchased: number;
  status: string;
  notes: string | null;
}

export interface Employee {
  id: string;
  name: string;
  national_id: string | null;
  phone: string | null;
  address: string | null;
  department_id: string | null;
  job_title: string | null;
  hire_date: string | null;
  base_salary: number;
  allowances: number;
  insurance: number;
  status: string;
}

export interface Payroll {
  id: string;
  employee_id: string;
  month: number;
  year: number;
  base_salary: number;
  allowances: number;
  deductions: number;
  insurance: number;
  advances: number;
  incentives: number;
  net_salary: number;
  status: string;
  notes: string | null;
  journal_entry_id: string | null;
}

export interface ActivityLog {
  id: string;
  user_id: string | null;
  user_name: string | null;
  action: string;
  module: string | null;
  details: string | null;
  created_at: string;
}
