// Everything a non-developer should edit lives in this file.
// Items marked PLACEHOLDER are guesses and must be confirmed before launch.

export const business = {
  name: 'Revive Pressure Washing',
  tagline: 'Make it look new again.',
  phone: '(000) 000-0000', // PLACEHOLDER
  phoneHref: '+10000000000', // PLACEHOLDER, digits only with +1
  email: 'hello@example.com', // PLACEHOLDER
  region: 'Dallas–Fort Worth',
  // PLACEHOLDER: confirm the cities actually served
  serviceArea: ['Fort Worth', 'Arlington', 'Keller', 'Southlake', 'Grapevine', 'Colleyville', 'North Richland Hills', 'Mansfield'],
  hours: 'Mon–Sat, 8am–6pm', // PLACEHOLDER
};

export type Service = {
  id: string;
  name: string;
  blurb: string;
  // Price model used by the instant estimate.
  // base + perUnit * units, where units come from the size slider (if sized).
  base: number;
  perUnit?: number;
  unitLabel?: string; // e.g. "sq ft of house"
  sized?: boolean;
  startingAt: number; // shown on the pricing cards
};

// PLACEHOLDER PRICES. Rough DFW market guesses so the estimate works.
// Replace every number with Revive's real pricing before launch.
export const services: Service[] = [
  {
    id: 'house',
    name: 'House soft wash',
    blurb: 'Low-pressure wash that kills mildew and algae without hurting siding, brick or paint.',
    base: 199,
    perUnit: 0.09,
    unitLabel: 'sq ft of home',
    sized: true,
    startingAt: 299,
  },
  {
    id: 'driveway',
    name: 'Driveway & sidewalks',
    blurb: 'Surface-cleaned concrete with no stripes. Oil and rust treatment available.',
    base: 149,
    startingAt: 149,
  },
  {
    id: 'patio',
    name: 'Patio & pool deck',
    blurb: 'Safe, even cleaning for pavers, stamped concrete and stone.',
    base: 129,
    startingAt: 129,
  },
  {
    id: 'fence',
    name: 'Fence restoration',
    blurb: 'Brings gray, weathered wood back to its original color.',
    base: 199,
    startingAt: 199,
  },
  {
    id: 'roof',
    name: 'Roof soft wash',
    blurb: 'Removes black streaks, the algae that shortens a roof’s life.',
    base: 349,
    perUnit: 0.1,
    unitLabel: 'sq ft of home',
    sized: true,
    startingAt: 449,
  },
];

// Discount when 2+ services are booked together (PLACEHOLDER).
export const bundleDiscount = 0.1;

// Estimate shown as a range: low = price, high = price * (1 + spread).
export const estimateSpread = 0.2;

export const homeSize = { min: 1000, max: 5000, step: 100, default: 2200 };

// PLACEHOLDER reviews. Replace with real Google reviews (with permission) before launch.
export const reviews = [
  { name: 'Placeholder review', area: 'Keller', text: 'Replace with a real customer review. Short, specific, and mentions the result.' },
  { name: 'Placeholder review', area: 'Southlake', text: 'Replace with a real customer review. Mentions being on time or easy to book.' },
  { name: 'Placeholder review', area: 'Fort Worth', text: 'Replace with a real customer review. Mentions the before/after.' },
];
