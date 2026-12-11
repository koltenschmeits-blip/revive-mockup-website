import type { APIRoute } from 'astro';
import { db, json, clip, cleanTouch } from '../../lib/server';

export const prerender = false;

const ALLOWED = new Set(['call_tap', 'text_tap', 'estimate_used', 'quote_cta', 'form_start', 'cart_add', 'wash_start', 'wash_complete']);

export const POST: APIRoute = async ({ request }) => {
  let body: Record<string, any>;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return json({ ok: false }, 400);
  }
  const type = clip(body.type, 40);
  if (!ALLOWED.has(type)) return json({ ok: false }, 400);

  const first = cleanTouch(body.first_touch);
  const last = cleanTouch(body.last_touch);
  const row = {
    type,
    detail: cleanTouch(body.detail),
    page: clip(body.page, 300) || null,
    channel: last.channel || first.channel || 'direct',
    first_channel: first.channel || null,
    utm_campaign: last.utm_campaign || null,
    session_id: clip(body.session_id, 100) || null,
  };

  const client = db();
  if (!client) console.log('[event]', row);
  else {
    const { error } = await client.from('events').insert(row);
    if (error) console.error('[event] insert failed', error);
  }
  return json({ ok: true });
};
