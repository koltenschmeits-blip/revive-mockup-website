import { services, bundleDiscount, estimateSpread, homeSize } from '../config/site';

export type Estimate = { low: number; high: number; discounted: boolean };

const round5 = (n: number) => Math.round(n / 5) * 5;

/** Same math runs in the browser (live estimate) and on the server (saved with the lead). */
export function estimate(serviceIds: string[], sqft: number): Estimate | null {
  const size = Math.min(homeSize.max, Math.max(homeSize.min, sqft || homeSize.default));
  const picked = services.filter((s) => serviceIds.includes(s.id));
  if (!picked.length) return null;
  let total = picked.reduce((sum, s) => {
    const price = s.base + (s.sized && s.perUnit ? s.perUnit * size : 0);
    return sum + Math.max(price, s.startingAt);
  }, 0);
  const discounted = picked.length > 1;
  if (discounted) total *= 1 - bundleDiscount;
  return { low: round5(total), high: round5(total * (1 + estimateSpread)), discounted };
}
