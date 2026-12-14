// Everything a non-developer should edit lives in this file.
// Items marked PLACEHOLDER are not confirmed yet.

export const business = {
  name: 'Revive Pressure Washing',
  owner: 'Kolten Schmeits',
  phone: '(817) 999-5713',
  phoneHref: '+18179995713',
  email: 'koltenschmeits@gmail.com',
  region: 'Dallas–Fort Worth',
  // PLACEHOLDER: confirm the cities actually served
  serviceArea: ['Fort Worth', 'Arlington', 'Keller', 'Southlake', 'Grapevine', 'Colleyville', 'North Richland Hills', 'Mansfield'],
  hours: 'Mon–Sat, 8am–6pm', // PLACEHOLDER
};

/** One flat rate for every surface. */
export const pricePerSqFt = 0.3;

export type Surface = {
  id: 'driveway' | 'house' | 'fence';
  name: string;
  short: string;
  blurb: string;
  // Measuring helper: sq ft = a × b
  a: { label: string; min: number; max: number; default: number };
  b: { label: string; min: number; max: number; default: number };
  presets: { label: string; a: number; b: number }[];
  note: string;
};

export const surfaces: Surface[] = [
  {
    id: 'driveway',
    name: 'Driveway wash',
    short: 'Driveway',
    blurb: 'Surface-cleaned concrete. Even, no stripes, oil and tire marks lifted.',
    a: { label: 'Length', min: 10, max: 120, default: 40 },
    b: { label: 'Width', min: 8, max: 40, default: 18 },
    presets: [
      { label: '1-car', a: 20, b: 20 },
      { label: '2-car', a: 40, b: 18 },
      { label: '3-car', a: 40, b: 25 },
    ],
    note: 'Length × width of the concrete.',
  },
  {
    id: 'house',
    name: 'House wash',
    short: 'House',
    blurb: 'Low-pressure soft wash that kills mildew and algae without hurting siding, brick or paint.',
    a: { label: 'Wall length (all sides)', min: 60, max: 600, default: 200 },
    b: { label: 'Wall height', min: 8, max: 30, default: 10 },
    presets: [
      { label: 'Small 1-story', a: 160, b: 10 },
      { label: 'Avg 1-story', a: 200, b: 10 },
      { label: '2-story', a: 160, b: 20 },
    ],
    // PLACEHOLDER: confirm with Kolten whether house sq ft = wall area or the home's living area.
    note: 'Measured as wall area (perimeter × height).',
  },
  {
    id: 'fence',
    name: 'Fence wash',
    short: 'Fence',
    blurb: 'Brings gray, weathered wood back toward its original color. One side or both.',
    a: { label: 'Fence length', min: 10, max: 600, default: 150 },
    b: { label: 'Height', min: 3, max: 10, default: 6 },
    presets: [
      { label: 'Side yard', a: 50, b: 6 },
      { label: 'Backyard', a: 150, b: 6 },
      { label: 'Full lot', a: 250, b: 6 },
    ],
    note: 'Length × height, one side.',
  },
];

// PLACEHOLDER reviews. Replace with real Google reviews (with permission) before launch.
export const reviews = [
  { name: 'Sample: Jessica M.', area: 'Keller', text: 'Our driveway had black mildew stripes for years. It honestly looks like new concrete now. Booking took two minutes.' },
  { name: 'Sample: David R.', area: 'Southlake', text: 'Got the price online, picked a day, and he showed up on time. The before and after photos were a nice touch.' },
  { name: 'Sample: Priya S.', area: 'Fort Worth', text: 'The fence went from gray to its real wood color. Fair price and no upsell at the door.' },
];

// Shown in the trust strip under the hero. Only list things that are true.
export const trust = [
  { title: 'Upfront pricing', text: '$0.30 per sq ft. You see the price before we show up.' },
  { title: 'Owner on every job', text: 'Kolten runs every wash himself. No random crews.' },
  { title: 'Free estimates', text: 'Size it online or text a photo. No pressure.' },
  { title: 'Safe on siding', text: 'Soft wash for homes, high pressure only on concrete.' },
];
