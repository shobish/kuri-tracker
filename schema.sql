-- ============================================================================
-- Kuri (Rotating Savings Group) Tracker - Supabase PostgreSQL Schema
-- ============================================================================
-- Run this entire script in your Supabase Dashboard -> SQL Editor.
--
-- IMPORTANT POST-RUN STEPS IN SUPABASE DASHBOARD:
-- 1. Authentication -> Providers -> Email:
--    - Enable Email provider.
--    - Disable "Confirm email" (optional, if creating admin user manually) or
--      create the admin user directly in Authentication -> Users -> Add User:
--        Email: shobishpp@gmail.com
--        Password: <your-strong-password>
--        Auto Confirm User: ON
--    - Authentication -> Sign In / Providers -> Disable "Allow new users to sign up"
--      (so no public user can register an account).
--
-- 2. Storage -> New Bucket:
--    - Name: member-photos
--    - Public bucket: ON (toggle enabled so public avatars load without signed URLs)
--    - Run the Storage RLS policies at the bottom of this file (or create via UI)
--      so only shobishpp@gmail.com can upload/update/delete files in member-photos.
--
-- 3. Database -> Replication (Realtime):
--    - Ensure `payments`, `months`, and `members` are enabled for Realtime
--      (included in the ALTER PUBLICATION statements below).
-- ============================================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

-- Members table (10 Kuri participants)
CREATE TABLE IF NOT EXISTS public.members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    photo_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Months table (10 months: Jan 2027 to Oct 2027)
CREATE TABLE IF NOT EXISTS public.months (
    month_no INTEGER PRIMARY KEY CHECK (month_no BETWEEN 1 AND 10),
    year_month TEXT NOT NULL UNIQUE, -- Format: 'YYYY-MM'
    label TEXT NOT NULL,             -- Format: 'Jan 2027'
    due_date DATE NOT NULL,          -- 9th of every month
    draw_date DATE NOT NULL,         -- 10th of every month
    winner_name TEXT,
    winner_member_id UUID REFERENCES public.members(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Payments table (one row per member per month)
CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    month_no INTEGER NOT NULL REFERENCES public.months(month_no) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    is_paid BOOLEAN NOT NULL DEFAULT false,
    paid_date DATE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT unique_month_member UNIQUE (month_no, member_id)
);

-- Helpful indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_payments_month_no ON public.payments(month_no);
CREATE INDEX IF NOT EXISTS idx_payments_member_id ON public.payments(member_id);
CREATE INDEX IF NOT EXISTS idx_months_year_month ON public.months(year_month);

-- ----------------------------------------------------------------------------
-- 2. SEED DATA: 10 MONTHS (JAN 2027 - OCT 2027)
--    Due Date: 9th of every month | Draw Date: 10th of every month
-- ----------------------------------------------------------------------------
INSERT INTO public.months (month_no, year_month, label, due_date, draw_date)
VALUES
    (1,  '2027-01', 'Jan 2027', '2027-01-09', '2027-01-10'),
    (2,  '2027-02', 'Feb 2027', '2027-02-09', '2027-02-10'),
    (3,  '2027-03', 'Mar 2027', '2027-03-09', '2027-03-10'),
    (4,  '2027-04', 'Apr 2027', '2027-04-09', '2027-04-10'),
    (5,  '2027-05', 'May 2027', '2027-05-09', '2027-05-10'),
    (6,  '2027-06', 'Jun 2027', '2027-06-09', '2027-06-10'),
    (7,  '2027-07', 'Jul 2027', '2027-07-09', '2027-07-10'),
    (8,  '2027-08', 'Aug 2027', '2027-08-09', '2027-08-10'),
    (9,  '2027-09', 'Sep 2027', '2027-09-09', '2027-09-10'),
    (10, '2027-10', 'Oct 2027', '2027-10-09', '2027-10-10')
ON CONFLICT (month_no) DO UPDATE SET
    year_month = EXCLUDED.year_month,
    label      = EXCLUDED.label,
    due_date   = EXCLUDED.due_date,
    draw_date  = EXCLUDED.draw_date;

-- ----------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.members  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.months   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if re-running script
DROP POLICY IF EXISTS "Public read-only members"  ON public.members;
DROP POLICY IF EXISTS "Admin full access members" ON public.members;
DROP POLICY IF EXISTS "Public read-only months"   ON public.months;
DROP POLICY IF EXISTS "Admin full access months"  ON public.months;
DROP POLICY IF EXISTS "Public read-only payments" ON public.payments;
DROP POLICY IF EXISTS "Admin full access payments" ON public.payments;

-- Public Read-Only (SELECT) policies
CREATE POLICY "Public read-only members"
    ON public.members
    FOR SELECT
    USING (true);

CREATE POLICY "Public read-only months"
    ON public.months
    FOR SELECT
    USING (true);

CREATE POLICY "Public read-only payments"
    ON public.payments
    FOR SELECT
    USING (true);

-- Admin Full Access (INSERT, UPDATE, DELETE) restricted strictly to shobishpp@gmail.com
CREATE POLICY "Admin full access members"
    ON public.members
    FOR ALL
    TO authenticated
    USING ((auth.jwt() ->> 'email') = 'shobishpp@gmail.com')
    WITH CHECK ((auth.jwt() ->> 'email') = 'shobishpp@gmail.com');

CREATE POLICY "Admin full access months"
    ON public.months
    FOR ALL
    TO authenticated
    USING ((auth.jwt() ->> 'email') = 'shobishpp@gmail.com')
    WITH CHECK ((auth.jwt() ->> 'email') = 'shobishpp@gmail.com');

CREATE POLICY "Admin full access payments"
    ON public.payments
    FOR ALL
    TO authenticated
    USING ((auth.jwt() ->> 'email') = 'shobishpp@gmail.com')
    WITH CHECK ((auth.jwt() ->> 'email') = 'shobishpp@gmail.com');

-- ----------------------------------------------------------------------------
-- 4. SUPABASE REALTIME PUBLICATION
-- ----------------------------------------------------------------------------
-- Enables live postgres_changes subscriptions for public and admin views
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'payments'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'months'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.months;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'members'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.members;
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. STORAGE BUCKET & POLICIES (member-photos)
-- ----------------------------------------------------------------------------
-- Create the public bucket `member-photos` if it doesn't exist
INSERT INTO storage.buckets (id, name, public)
VALUES ('member-photos', 'member-photos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Storage RLS policies for member-photos
DROP POLICY IF EXISTS "Public read member photos"  ON storage.objects;
DROP POLICY IF EXISTS "Admin upload member photos" ON storage.objects;
DROP POLICY IF EXISTS "Admin update member photos" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete member photos" ON storage.objects;

CREATE POLICY "Public read member photos"
    ON storage.objects
    FOR SELECT
    USING (bucket_id = 'member-photos');

CREATE POLICY "Admin upload member photos"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'member-photos'
        AND (auth.jwt() ->> 'email') = 'shobishpp@gmail.com'
    );

CREATE POLICY "Admin update member photos"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'member-photos'
        AND (auth.jwt() ->> 'email') = 'shobishpp@gmail.com'
    );

CREATE POLICY "Admin delete member photos"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'member-photos'
        AND (auth.jwt() ->> 'email') = 'shobishpp@gmail.com'
    );
