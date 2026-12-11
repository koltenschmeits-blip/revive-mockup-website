import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const env = (k: string): string | undefined => process.env[k] ?? (import.meta.env as Record<string, string | undefined>)[k];

let client: SupabaseClient | null | undefined;

/** Returns null until SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set (site still works, leads just log). */
export function db(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = env('SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  client = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  return client;
}

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

export const clip = (v: unknown, n = 500): string => (typeof v === 'string' ? v.trim().slice(0, n) : '');

/** Keeps only plain string fields from the attribution objects, so junk can't be stored. */
export function cleanTouch(t: unknown): Record<string, string> {
  if (!t || typeof t !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(t as Record<string, unknown>).slice(0, 20)) {
    if (/^[a-z_]{1,30}$/.test(k) && typeof v === 'string') out[k] = v.slice(0, 500);
  }
  return out;
}

/** Optional email alert for each new lead via Resend. Skipped silently if not configured. */
export async function notify(subject: string, text: string) {
  const key = env('RESEND_API_KEY');
  const to = env('LEAD_NOTIFY_EMAIL');
  if (!key || !to) return;
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: 'Revive Leads <onboarding@resend.dev>', to: [to], subject, text }),
    });
  } catch (e) {
    console.error('lead email failed', e);
  }
}
