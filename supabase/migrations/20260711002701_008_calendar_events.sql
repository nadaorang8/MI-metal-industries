/*
# Calendar Events Table

## Overview
Creates a table for storing calendar events (meetings, deadlines, deliveries, etc.)

## New Tables
### calendar_events
- id: uuid primary key
- title: event title
- description: optional description
- event_date: date of the event
- event_type: meeting, deadline, delivery, production, maintenance, other
- status: pending, completed, cancelled
- created_by: reference to app_users
- created_at: timestamp

## Security
- RLS enabled, anon+authenticated can read/write
*/

CREATE TABLE IF NOT EXISTS calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  event_date date NOT NULL,
  event_type text DEFAULT 'other',
  status text DEFAULT 'pending',
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE calendar_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_calendar_events" ON calendar_events;
CREATE POLICY "read_calendar_events" ON calendar_events FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_calendar_events" ON calendar_events;
CREATE POLICY "write_calendar_events" ON calendar_events FOR ALL
  TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_calendar_events_date ON calendar_events(event_date);
