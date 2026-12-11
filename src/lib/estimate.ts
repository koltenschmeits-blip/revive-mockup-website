import { surfaces, pricePerSqFt } from '../config/site';

export type CartItem = { id: string; sqft: number };
export type Quote = { lines: { id: string; name: string; sqft: number; price: number }[]; total: number };

const MAX_SQFT = 20000;

/** Same math in the browser (live total) and on the server (saved with the lead). */
export function quote(items: CartItem[]): Quote {
  const lines = items
    .map((it) => {
      const s = surfaces.find((x) => x.id === it.id);
      const sqft = Math.round(Math.min(MAX_SQFT, Math.max(0, Number(it.sqft) || 0)));
      return s && sqft > 0 ? { id: s.id, name: s.name, sqft, price: Math.round(sqft * pricePerSqFt) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  return { lines, total: lines.reduce((t, l) => t + l.price, 0) };
}
