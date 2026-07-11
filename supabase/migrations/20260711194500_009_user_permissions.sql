/*
# User Permissions System

## Overview
Creates a table for per-user, per-module, per-action permissions.
Each user can have specific CRUD permissions for each module.

## New Tables

### user_permissions
- user_id: reference to app_users
- module: module name (accounts, inventory, sales, purchasing, production, hr, settings, calendar)
- can_create: boolean
- can_edit: boolean
- can_delete: boolean

## Security
- RLS enabled, anon+authenticated can read/write
*/

CREATE TABLE IF NOT EXISTS user_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  module text NOT NULL,
  can_create boolean DEFAULT false,
  can_edit boolean DEFAULT false,
  can_delete boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, module)
);

ALTER TABLE user_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_user_permissions" ON user_permissions;
CREATE POLICY "read_user_permissions" ON user_permissions FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_user_permissions" ON user_permissions;
CREATE POLICY "write_user_permissions" ON user_permissions FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);
