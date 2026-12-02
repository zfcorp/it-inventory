-- ============================================================
-- Migration 003: SCHEMA RECONCILE
-- Aligns the database with what the application actually writes.
--
-- Adds:
--   * employees.position (text)  — sent by EmployeesPage for months
--   * assets.location (text)     — physical location, exported in reports
--
-- Reconciles CHECK constraints with the union of statuses used in code
-- (src/types/index.ts, src/utils/constants.ts) and the DB:
--   assets.status:            ...existing... + Released, Disposed, Issued
--   maintenance_records.result:            + Broken, Retired
--   replacement_requests.status:           + Cancelled
--
-- Adds a server-side trigger maintaining assets.updated_at.
--
-- All statements are idempotent; the live database may already have
-- some of these applied out-of-band, so this file is safe to re-run.
--
-- WHAT TO VERIFY AFTER RUNNING (Supabase SQL Editor):
--   1. SELECT position FROM employees LIMIT 1;         -- column exists
--   2. SELECT location FROM assets LIMIT 1;             -- column exists
--   3. \d assets                                       -- status check
--      includes: Released, Disposed, Issued
--   4. INSERT/UPDATE a row with status 'Released' or
--      maintenance result 'Broken' — must succeed.
--   5. UPDATE an asset row; updated_at must change.
--
-- Single source of truth for statuses (keep in sync):
--   src/types/index.ts -> AssetStatus, MaintenanceResult, ReplacementStatus
--   src/utils/constants.ts -> ASSET_STATUSES, REPLACEMENT_STATUSES
-- ============================================================

-- ─── 1. Missing columns ──────────────────────────────────────
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS position TEXT;

ALTER TABLE public.assets
  ADD COLUMN IF NOT EXISTS location TEXT;

-- ─── 2. assets.status CHECK — full union ────────────────────
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.assets'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.assets DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.assets
  ADD CONSTRAINT assets_status_check CHECK (status IN (
    'Working', 'Available', 'Issued', 'Under Repair',
    'For Replacement', 'Replaced', 'Returned', 'Damaged',
    'Missing', 'Retired', 'Released', 'Disposed'
  ));

-- ─── 3. maintenance_records.result CHECK — full union ───────
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.maintenance_records'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%result%'
  LOOP
    EXECUTE format('ALTER TABLE public.maintenance_records DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.maintenance_records
  ADD CONSTRAINT maintenance_records_result_check CHECK (result IN (
    'Resolved', 'Ongoing', 'Replaced', 'Broken', 'Retired'
  ));

-- ─── 4. replacement_requests.status CHECK — full union ──────
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.replacement_requests'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.replacement_requests DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.replacement_requests
  ADD CONSTRAINT replacement_requests_status_check CHECK (status IN (
    'Requested', 'For Approval', 'Approved', 'For Purchase',
    'Purchased', 'Issued', 'Completed', 'Cancelled'
  ));

-- ─── 5. Server-side assets.updated_at trigger ────────────────
CREATE OR REPLACE FUNCTION public.set_assets_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assets_updated_at ON public.assets;
CREATE TRIGGER trg_assets_updated_at
  BEFORE UPDATE ON public.assets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_assets_updated_at();
