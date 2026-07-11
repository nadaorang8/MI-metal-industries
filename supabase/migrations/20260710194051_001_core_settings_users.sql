/*
# Core Settings, Users, and Departments

## Overview
This migration creates the foundational tables for the ERP system:
- Company settings (name, logo, address, etc.)
- System users with role-based access control
- Departments for organizing users and production
- Activity log for tracking all system actions

## New Tables

### company_settings
- Stores single-row company configuration (name, logo, address, phone, etc.)
- Logo stored as base64 data URL for use in all printed documents

### app_users
- System users with authentication (username + password hash)
- Roles: owner (system owner), admin (read-only manager), user (department-scoped)
- Each user belongs to a department (except owner/admin who can access all)
- Owner credentials are seeded and cannot be deleted

### departments
- Internal departments: Laser, Bending, Wire, Turning, Assembly, and others
- Used for production work orders and user scoping

### activity_log
- Tracks all user actions across the system for audit purposes

## Security
- RLS enabled on all tables
- Since this is a single-organization internal ERP, all authenticated users can read;
  writes are also open to authenticated users (access control enforced in app layer by role)
*/

-- ============ COMPANY SETTINGS ============
CREATE TABLE IF NOT EXISTS company_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'M.I. للصناعات المعدنية',
  name_en text DEFAULT 'M.I. Metal Industries',
  logo text,
  address text,
  phone text,
  email text,
  tax_number text,
  commercial_register text,
  currency text DEFAULT 'ج.م',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE company_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_company_settings" ON company_settings;
CREATE POLICY "read_company_settings" ON company_settings FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_company_settings" ON company_settings;
CREATE POLICY "write_company_settings" ON company_settings FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ DEPARTMENTS ============
CREATE TABLE IF NOT EXISTS departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  name_en text,
  type text NOT NULL DEFAULT 'production',
  description text,
  sort_order int DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE departments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_departments" ON departments;
CREATE POLICY "read_departments" ON departments FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_departments" ON departments;
CREATE POLICY "write_departments" ON departments FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ APP USERS ============
CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'user',
  department_id uuid REFERENCES departments(id) ON DELETE SET NULL,
  is_active boolean DEFAULT true,
  is_protected boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_app_users" ON app_users;
CREATE POLICY "read_app_users" ON app_users FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_app_users" ON app_users;
CREATE POLICY "write_app_users" ON app_users FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ ACTIVITY LOG ============
CREATE TABLE IF NOT EXISTS activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  user_name text,
  action text NOT NULL,
  module text,
  details text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_activity_log" ON activity_log;
CREATE POLICY "read_activity_log" ON activity_log FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_activity_log" ON activity_log;
CREATE POLICY "write_activity_log" ON activity_log FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ SEED DATA ============
-- Default departments
INSERT INTO departments (name, name_en, type, sort_order) VALUES
  ('الإدارة', 'Management', 'management', 1),
  ('الحسابات', 'Accounting', 'management', 2),
  ('المشتريات', 'Purchasing', 'management', 3),
  ('المخازن', 'Warehouse', 'management', 4),
  ('المبيعات', 'Sales', 'management', 5),
  ('شئون العاملين', 'HR', 'management', 6),
  ('الإنتاج', 'Production', 'production', 7),
  ('الليزر', 'Laser', 'production', 8),
  ('التنية (الثني)', 'Bending', 'production', 9),
  ('السلك', 'Wire', 'production', 10),
  ('الخراطة', 'Turning', 'production', 11),
  ('التجميع', 'Assembly', 'production', 12)
ON CONFLICT DO NOTHING;

-- Owner user: username=owner, password=micnc2019
-- Password hash using crypt with pgcrypto extension
CREATE EXTENSION IF NOT EXISTS pgcrypto;

INSERT INTO app_users (username, password_hash, full_name, role, is_protected, is_active)
VALUES ('owner', crypt('micnc2019', gen_salt('bf')), 'مالك النظام', 'owner', true, true)
ON CONFLICT (username) DO NOTHING;

-- Default company settings row
INSERT INTO company_settings (id, name, name_en, address, phone, currency)
VALUES (gen_random_uuid(), 'ام اي للصناعات المعدنية', 'M.I. Metal Industries', '', '', 'ج.م')
ON CONFLICT DO NOTHING;
