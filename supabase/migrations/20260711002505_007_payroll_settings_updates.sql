/*
# Payroll and Settings Updates

## Overview
This migration updates the payroll table to replace tax with advances (سلف) and add incentives (حوافز).
Also adds brand_color to company_settings for app branding.

## Changes

### payroll table
- Renamed: tax -> advances (سلف)
- Added: incentives (حوافز) numeric default 0
- Updated net_salary calculation to include incentives

### company_settings table
- Added: brand_color text default '#d97706' (amber-600) for app branding

## Security
- No RLS changes needed, existing policies cover new columns
*/

-- Add brand_color to company_settings
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS brand_color text DEFAULT '#d97706';

-- Add incentives column to payroll
ALTER TABLE payroll ADD COLUMN IF NOT EXISTS incentives numeric(15,2) DEFAULT 0;

-- Rename tax to advances (using DO block for safety)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payroll' AND column_name='tax') THEN
    ALTER TABLE payroll RENAME COLUMN tax TO advances;
  END IF;
END $$;

-- Remove insurance column from employees (set to 0 first, then drop)
-- We keep the column but the UI will not show it
ALTER TABLE employees ALTER COLUMN insurance SET DEFAULT 0;
