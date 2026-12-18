import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// ============================================================================
// Supabase & Kuri Business Configuration
// Replace SUPABASE_URL and SUPABASE_ANON_KEY with your project's credentials
// from Supabase Dashboard -> Project Settings -> API.
// ============================================================================
export const SUPABASE_URL = 'https://nbicmbfpsjuikabgpshc.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_OZT6NzNvnCuc0UoVScSWiA_61mq5exq';

export const KURI_CONFIG = {
  ADMIN_EMAIL: 'shobishpp@gmail.com',
  MONTHLY_CONTRIBUTION: 5000,
  TOTAL_MEMBERS: 10,
  TOTAL_MONTHS: 10,
  TOTAL_POOL: 50000,
  CURRENCY_SYMBOL: '₹',
  STORAGE_BUCKET: 'member-photos',
};

export function isSupabaseConfigured() {
  return (
    Boolean(SUPABASE_URL) &&
    Boolean(SUPABASE_ANON_KEY) &&
    !SUPABASE_URL.includes('YOUR_PROJECT_REF') &&
    !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY')
  );
}

export const supabase = isSupabaseConfigured()
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
