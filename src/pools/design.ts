import { shapes, finishes, decks, spas, ledges, features, lights, fixedLines, pricingRules, type Rule, type ShapeDef } from './config';
import { outlines, area, perimeter, offset, makeProfile, depthAt, densify, type ShapeId } from './shapes';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening';

export type Design = {
  shape: ShapeId;
  L: number;
  W: number;
  finish: string;
  deck: string;
  spa: string;
  ledge: string;
  features: string[];
  light: string;
};

export const FEATURE_QTY: Record<string, number> = { fire: 2, jets: 4 };

export function defaultDesign(): Design {
  return { shape: 'costa', L: 34, W: 18, finish: 'quartz-aqua', deck: 'travertine', spa: 'spillover', ledge: 'ledge-bubblers', features: ['sheer', 'fire'], light: 'warm' };
}

export const shapeDef = (id: string): ShapeDef => shapes.find((s) => s.id === id) ?? shapes[0];

/** Fixes anything invalid (bad ids, out-of-range sizes) so a shared link can never break the page. */
export function sanitize(d: Partial<Design>): Design {
  const def = defaultDesign();
  const s = shapeDef(d.shape ?? def.shape);
  const pick = (v: string | undefined, list: { id: string }[], fb: string) => (list.some((o) => o.id === v) ? (v as string) : fb);
  const clamp = (v: unknown, r: { min: number; max: number; def: number }) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(Math.min(r.max, Math.max(r.min, n))) : r.def;
  };
  return {
    shape: s.id,
    L: clamp(d.L, s.L),
    W: clamp(d.W, s.W),
    finish: pick(d.finish, finishes, def.finish),
    deck: pick(d.deck, decks, def.deck),
    spa: pick(d.spa, spas, def.spa),
    ledge: pick(d.ledge, ledges, def.ledge),
    features: Array.isArray(d.features) ? [...new Set(d.features.filter((f) => features.some((o) => o.id === f)))] : def.features,
    light: pick(d.light, lights, def.light),
  };
}

export function geometryOf(d: Design) {
  const s = shapeDef(d.shape);
  const outline = outlines[s.id](d.L, d.W);
  const profile = makeProfile(outline, { ledge: d.ledge !== 'none' && !s.flat, shallow: s.shallow, deep: s.deep, flat: s.flat });
  const waterArea = Math.abs(area(outline));
  const per = perimeter(outline);
  // Interior surface = floor + walls (sampled along the edge, using the real depth at each point).
  const dense = densify(outline, 1, profile.map((p) => p.x));
  let wallArea = 0;
  for (let i = 0; i < dense.length; i++) {
    const a = dense[i], b = dense[(i + 1) % dense.length];
    wallArea += Math.hypot(b.x - a.x, b.z - a.z) * ((depthAt(profile, a.x) + depthAt(profile, b.x)) / 2);
  }
  const deckOuter = Math.abs(area(offset(outline, pricingRules.deckWidth + 1)));
  const deckArea = deckOuter - Math.abs(area(offset(outline, 1)));
  const gallons = waterArea * (profile.reduce((s2, p, i, arr) => (i ? s2 + ((p.d + arr[i - 1].d) / 2) * (p.x - arr[i - 1].x) : 0), 0) / (profile[profile.length - 1].x - profile[0].x)) * 7.48;
  return { shape: s, outline, profile, waterArea, perimeter: per, interiorArea: waterArea + wallArea, deckArea, gallons };
}

export type Line = { group: string; name: string; detail?: string; amount: number };

const money = (n: number) => Math.round(n / 10) * 10;

function apply(rule: Rule, g: ReturnType<typeof geometryOf>, qty = 1): { amount: number; detail?: string } {
  switch (rule.kind) {
    case 'flat': return { amount: rule.amount };
    case 'none': return { amount: 0 };
    case 'each': return { amount: rule.amount * qty, detail: `${qty} × $${rule.amount.toLocaleString()} per ${rule.unit}` };
    case 'perLinFt': return { amount: rule.amount * g.perimeter, detail: `${Math.round(g.perimeter)} lin ft × $${rule.amount}` };
    case 'perSqFt': {
      const sq = rule.basis === 'water' ? g.waterArea : rule.basis === 'interior' ? g.interiorArea : g.deckArea;
      return { amount: rule.amount * sq, detail: `${Math.round(sq).toLocaleString()} sq ft × $${rule.amount}` };
    }
  }
}

/** Preliminary estimate from the builder's pricing rules. Nothing here is guessed by AI. */
export function estimate(d: Design) {
  const g = geometryOf(d);
  const r = pricingRules;
  const lines: Line[] = [];
  const mult = r.shapeMultiplier[g.shape.family];
  lines.push({ group: 'Pool', name: `${g.shape.name} shell, ${d.L} × ${d.W} ft`, detail: `${Math.round(g.waterArea)} sq ft of water${mult !== 1 ? `, ${g.shape.family.toLowerCase()} ×${mult}` : ''}`, amount: money((r.pool.base + r.pool.perSqFtWater * g.waterArea) * mult) });
  const fin = finishes.find((f) => f.id === d.finish)!;
  lines.push({ group: 'Pool', name: `${fin.name} interior`, ...round(apply(fin.price, g)) });
  const deck = decks.find((x) => x.id === d.deck)!;
  lines.push({ group: 'Deck', name: `${deck.name} decking`, ...round(apply(deck.price, g)) });
  const ledge = ledges.find((x) => x.id === d.ledge)!;
  if (ledge.price.kind !== 'none' && !g.shape.flat) lines.push({ group: 'Pool', name: ledge.name, ...round(apply(ledge.price, g)) });
  const spa = spas.find((x) => x.id === d.spa)!;
  if (spa.price.kind !== 'none') lines.push({ group: 'Features', name: spa.name, ...round(apply(spa.price, g)) });
  for (const fid of d.features) {
    const f = features.find((x) => x.id === fid)!;
    lines.push({ group: 'Features', name: f.name, ...round(apply(f.price, g, FEATURE_QTY[fid] ?? 1)) });
  }
  const light = lights.find((x) => x.id === d.light)!;
  const nLights = Math.max(r.minLights, Math.round(g.perimeter * r.lightsPerFt)) + (d.spa !== 'none' ? 1 : 0);
  lines.push({ group: 'Lighting', name: `${light.name} pool lights`, ...round(apply(light.price, g, nLights)) });
  for (const f of fixedLines) lines.push({ group: 'Included', name: f.name, amount: f.amount });
  const total = lines.reduce((s, l) => s + l.amount, 0);
  const rt = (n: number) => Math.round(n / r.range.roundTo) * r.range.roundTo;
  return { lines, total, low: rt(total * r.range.low), high: rt(total * r.range.high), geo: g, nLights };
}

function round(x: { amount: number; detail?: string }) {
  return { amount: money(x.amount), detail: x.detail };
}

// ---------- Share links ----------

export function encode(d: Design): string {
  const s = [d.shape, d.L, d.W, d.finish, d.deck, d.spa, d.ledge, d.features.join('.'), d.light].join('~');
  return btoa(s).replace(/=+$/, '');
}

export function decode(s: string): Design | null {
  try {
    const [shape, L, W, finish, deck, spa, ledge, feats, light] = atob(s).split('~');
    return sanitize({ shape: shape as ShapeId, L: +L, W: +W, finish, deck, spa, ledge, features: feats ? feats.split('.') : [], light });
  } catch {
    return null;
  }
}

export function summary(d: Design): string[] {
  const s = shapeDef(d.shape);
  const nm = (list: { id: string; name: string }[], id: string) => list.find((o) => o.id === id)?.name ?? id;
  return [
    `${s.name} (${s.family.toLowerCase()}), ${d.L} × ${d.W} ft`,
    `${nm(finishes, d.finish)} interior`,
    `${nm(decks, d.deck)} deck`,
    d.spa === 'none' ? 'No spa' : nm(spas, d.spa),
    s.flat ? 'Entry steps' : nm(ledges, d.ledge),
    ...d.features.map((f) => nm(features, f)),
    `${nm(lights, d.light)} lighting`,
  ];
}
