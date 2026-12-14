"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY_ =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const CONFIG_ERROR =
  !URL_ || !KEY_
    ? "Supabase is not configured. Copy .env.local.example to .env.local and fill in your project URL and key, then restart."
    : null;

/** Browser-side Supabase client (singleton). Security is enforced by RLS. */
export function supabase(): SupabaseClient {
  if (client) return client;
  if (CONFIG_ERROR) throw new Error(CONFIG_ERROR);
  client = createClient(URL_!, KEY_!, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  return client;
}
