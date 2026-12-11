import type { APIRoute } from 'astro';
import { db, json, clip, cleanTouch, notify } from '../../lib/server';
import { estimate } from '../../lib/estimate';
import { services } from '../../config/site';

export const prerender = false;

export const POST: APIRoute = async ({ request, redirect }) => {
  // JSON from the normal form; plain form posts only happen if JavaScript failed to load.
  const isFormPost = !(request.headers.get('content-type') || '').includes('application/json');
  let body: Record<string, any>;
  try {
    if (isFormPost) {
      const fd = await request.formData();
      body = { ...Object.fromEntries(fd), services: fd.getAll('services') };
    } else body = await request.json();
  } catch {
    return json({ ok: false, error: 'Bad request' }, 400);
  }
  const reply = (data: { ok: boolean; error?: string }, status = 200) =>
    isFormPost ? (data.ok ? redirect('/thanks', 303) : new Response(data.error, { status })) : json(data, status);

  // Honeypot: real people never fill the hidden "company" field.
  if (clip(body.company)) return reply({ ok: true });

  const name = clip(body.name, 100);
  const phone = clip(body.phone, 30);
  const email = clip(body.email, 200);
  if (!name || phone.replace(/\D/g, '').length < 10) {
    return reply({ ok: false, error: 'Please add your name and a 10-digit phone number.' }, 422);
  }

  const validIds = new Set(services.map((s) => s.id));
  const serviceIds: string[] = Array.isArray(body.services) ? body.services.filter((s: unknown) => typeof s === 'string' && validIds.has(s)).slice(0, 10) : [];
  const sqft = Number(body.sqft) || 0;
  const est = estimate(serviceIds, sqft); // recomputed server-side, not trusted from the browser

  const first = cleanTouch(body.first_touch);
  const last = cleanTouch(body.last_touch);

  const lead = {
    name,
    phone,
    email: email || null,
    address: clip(body.address, 300) || null,
    message: clip(body.message, 2000) || null,
    services: serviceIds,
    sqft: sqft || null,
    estimate_low: est?.low ?? null,
    estimate_high: est?.high ?? null,
    channel: last.channel || first.channel || 'direct',
    first_channel: first.channel || null,
    utm_source: last.utm_source || null,
    utm_medium: last.utm_medium || null,
    utm_campaign: last.utm_campaign || null,
    referrer: last.referrer || null,
    landing_page: last.landing_page || null,
    first_touch: first,
    last_touch: last,
    session_id: clip(body.session_id, 100) || null,
    user_agent: clip(request.headers.get('user-agent'), 300) || null,
  };

  const client = db();
  if (!client) {
    console.log('[lead] Supabase not configured yet. Lead:', lead);
  } else {
    const { error } = await client.from('leads').insert(lead);
    if (error) {
      console.error('[lead] insert failed', error);
      return reply({ ok: false, error: 'Something went wrong. Please call or text us instead.' }, 500);
    }
  }

  const estText = est ? `$${est.low}–$${est.high}` : 'n/a';
  await notify(
    `New quote request: ${name} (${lead.channel})`,
    [`Name: ${name}`, `Phone: ${phone}`, `Email: ${email}`, `Address: ${lead.address ?? ''}`, `Services: ${serviceIds.join(', ')}`, `Home size: ${sqft || 'n/a'}`, `Estimate shown: ${estText}`, `Source: ${lead.channel}`, `Message: ${lead.message ?? ''}`].join('\n'),
  );

  return reply({ ok: true });
};
