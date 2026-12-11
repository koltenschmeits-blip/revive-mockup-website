// Captures where a visitor came from, so every lead and call tap can be tied to a source.
// First touch = how they originally found the site. Last touch = the visit that converted.

const KEY_FIRST = 'rv_first_touch';
const KEY_LAST = 'rv_last_touch';
const KEY_SESSION = 'rv_session';
const PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid', 'ttclid', 'ref'] as const;

export type Touch = Partial<Record<(typeof PARAMS)[number], string>> & {
  referrer?: string;
  landing_page?: string;
  ts?: string;
  channel?: string;
};

function read(key: string, store: Storage = localStorage): Touch | null {
  try {
    return JSON.parse(store.getItem(key) || 'null');
  } catch {
    return null;
  }
}

/** A simple, readable channel label. Used for the "leads by source" report. */
export function channelOf(t: Touch): string {
  const src = (t.utm_source || '').toLowerCase();
  const med = (t.utm_medium || '').toLowerCase();
  const ref = (t.referrer || '').toLowerCase();
  if (t.gclid || t.gbraid || t.wbraid || (src === 'google' && /cpc|ppc|paid/.test(med))) return 'google_ads';
  if (src.includes('lsa') || src.includes('local_services')) return 'google_lsa';
  if (src === 'gbp' || src.includes('google_business') || med === 'gbp') return 'google_business_profile';
  if (t.fbclid || /facebook|instagram|meta|fb|ig/.test(src)) return /cpc|paid|ad/.test(med) ? 'meta_ads' : 'social';
  if (t.ttclid || src.includes('tiktok')) return 'tiktok';
  if (t.msclkid) return 'bing_ads';
  if (/nfc|qr|yard|door|flyer|truck|card/.test(src + med)) return 'offline_' + (src || med);
  if (src) return src;
  if (/google\.|bing\.|duckduckgo\.|yahoo\./.test(ref)) return 'organic_search';
  if (/facebook\.|instagram\.|tiktok\.|t\.co|nextdoor\./.test(ref)) return 'social';
  if (ref && !ref.includes(location.hostname)) return 'referral';
  return 'direct';
}

export function captureTouch(): void {
  const url = new URL(location.href);
  const t: Touch = {};
  for (const p of PARAMS) {
    const v = url.searchParams.get(p);
    if (v) t[p] = v.slice(0, 200);
  }
  const externalRef = document.referrer && !document.referrer.includes(location.hostname) ? document.referrer : '';
  const isNewVisit = !sessionStorage.getItem(KEY_SESSION);
  const hasSignal = Object.keys(t).length > 0 || externalRef;

  if (isNewVisit || hasSignal) {
    t.referrer = externalRef.slice(0, 500);
    t.landing_page = (location.pathname + location.search).slice(0, 500);
    t.ts = new Date().toISOString();
    t.channel = channelOf(t);
    // Only overwrite last touch for a fresh visit or a visit with real source info.
    try {
      if (!read(KEY_FIRST)) localStorage.setItem(KEY_FIRST, JSON.stringify(t));
      if (hasSignal || !read(KEY_LAST)) localStorage.setItem(KEY_LAST, JSON.stringify(t));
      sessionStorage.setItem(KEY_SESSION, crypto.randomUUID?.() || String(Date.now()));
    } catch {}
  }
}

export function getAttribution() {
  let session = '';
  try {
    session = sessionStorage.getItem(KEY_SESSION) || '';
  } catch {}
  return { first_touch: read(KEY_FIRST) || {}, last_touch: read(KEY_LAST) || {}, session_id: session };
}

/** Fire-and-forget event (call taps, text taps, estimate used). Never blocks the user. */
export function track(type: string, detail: Record<string, unknown> = {}): void {
  if (import.meta.env.PUBLIC_DEMO) return;
  const body = JSON.stringify({ type, detail, page: location.pathname, ...getAttribution() });
  try {
    if (!navigator.sendBeacon?.('/api/event', new Blob([body], { type: 'application/json' }))) {
      fetch('/api/event', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {});
    }
  } catch {}
}

/** Tracks every tel: and sms: link tap on the page. */
export function trackContactTaps(): void {
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest?.('a[href^="tel:"], a[href^="sms:"]') as HTMLAnchorElement | null;
    if (!a) return;
    track(a.href.startsWith('tel:') ? 'call_tap' : 'text_tap', { location: a.dataset.loc || '' });
  });
}
