/**
 * Supabase browser client — singleton used throughout the frontend.
 *
 * Required env vars in .env.local:
 *   NEXT_PUBLIC_SUPABASE_URL      — from Supabase Dashboard → Settings → API
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY — from Supabase Dashboard → Settings → API
 */

import { createClient } from "@supabase/supabase-js";

const supabaseUrl      = process.env.NEXT_PUBLIC_SUPABASE_URL      ?? "";
const supabaseAnonKey  = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

/**
 * The Supabase client.  When env vars are not yet set the client is created
 * with placeholder values — all API calls will gracefully fail and the app
 * falls back to localStorage-only mode.
 */
export const supabase = createClient(
  supabaseUrl  || "https://placeholder.supabase.co",
  supabaseAnonKey || "placeholder-anon-key",
);

export type { Session, User } from "@supabase/supabase-js";
