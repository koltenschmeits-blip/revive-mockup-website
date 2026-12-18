// ─────────────────────────────────────────────────────────────────────────────
// Builder configuration. To set this demo up for a real pool builder, edit this
// file: name, contact details, colors, which options they offer, and their prices.
// Every price below is DEMO pricing, made up for illustration.
// ─────────────────────────────────────────────────────────────────────────────

import type { ShapeId } from './shapes';

export const builder = {
  name: 'Velaro Pools',
  short: 'Velaro',
  tagline: 'Custom pools, designed before we break ground.',
  region: 'Dallas–Fort Worth',
  phone: '(214) 555-0148', // fictional (555 number)
  email: 'design@velaropools.example', // fictional
  demo: true, // shows the "concept demo" labels
  studio: { name: 'Motion Theory Studio', url: '#' },
};

// ---------- Catalog ----------

export type ShapeDef = {
  id: ShapeId;
  name: string;
  family: 'Rectangular' | 'Freeform' | 'Geometric';
  blurb: string;
  tags: string[];
  L: { min: number; max: number; def: number };
  W: { min: number; max: number; def: number };
  shallow: number;
  deep: number;
  flat?: boolean;
};

export const shapes: ShapeDef[] = [
  { id: 'linea', name: 'Linea', family: 'Rectangular', blurb: 'Clean modern rectangle. Works with every feature.', tags: ['Tanning ledge', 'Auto cover ready', 'Raised wall'], L: { min: 24, max: 50, def: 36 }, W: { min: 12, max: 22, def: 16 }, shallow: 3.5, deep: 6 },
  { id: 'marbella', name: 'Marbella', family: 'Rectangular', blurb: 'Classic Roman ends for a formal, symmetrical yard.', tags: ['Tanning ledge', 'Built-in spa'], L: { min: 26, max: 48, def: 36 }, W: { min: 13, max: 22, def: 17 }, shallow: 3.5, deep: 6 },
  { id: 'costa', name: 'Costa', family: 'Freeform', blurb: 'Soft lagoon curves that feel like a resort.', tags: ['Tanning ledge', 'Rock waterfall', 'Built-in spa'], L: { min: 24, max: 46, def: 34 }, W: { min: 14, max: 24, def: 18 }, shallow: 3.5, deep: 6 },
  { id: 'laguna', name: 'Laguna', family: 'Freeform', blurb: 'Kidney curve that wraps around a seating area.', tags: ['Tanning ledge', 'Built-in spa'], L: { min: 24, max: 44, def: 32 }, W: { min: 14, max: 22, def: 17 }, shallow: 3.5, deep: 6 },
  { id: 'sierra', name: 'Sierra', family: 'Geometric', blurb: 'L-shape: lap lane up front, play area in back.', tags: ['Tanning ledge', 'Swim lane', 'Raised wall'], L: { min: 30, max: 50, def: 40 }, W: { min: 16, max: 26, def: 20 }, shallow: 3.5, deep: 5.5 },
  { id: 'athena', name: 'Athena', family: 'Geometric', blurb: 'Chamfered corners with a sculpted, architectural edge.', tags: ['Tanning ledge', 'Raised wall', 'Built-in spa'], L: { min: 24, max: 46, def: 34 }, W: { min: 13, max: 22, def: 17 }, shallow: 3.5, deep: 6 },
  { id: 'corsa', name: 'Corsa', family: 'Rectangular', blurb: 'Long, narrow lap pool for real swimming.', tags: ['Swim lane', 'Auto cover ready'], L: { min: 36, max: 60, def: 45 }, W: { min: 8, max: 12, def: 10 }, shallow: 4, deep: 4.5, flat: true },
  { id: 'cove', name: 'Cove', family: 'Rectangular', blurb: 'Compact plunge pool for small yards.', tags: ['Small yard', 'Auto cover ready'], L: { min: 12, max: 22, def: 17 }, W: { min: 8, max: 12, def: 10 }, shallow: 4.5, deep: 5, flat: true },
];

export type Option = { id: string; name: string; blurb?: string; swatch?: string; price: Rule };

/** A pricing rule, set by the builder. */
export type Rule =
  | { kind: 'flat'; amount: number }
  | { kind: 'perSqFt'; basis: 'water' | 'interior' | 'deck'; amount: number }
  | { kind: 'perLinFt'; basis: 'perimeter'; amount: number }
  | { kind: 'each'; amount: number; unit: string }
  | { kind: 'none' };

/** Interior finish. `water` is the color the water reads as over this finish. */
export type Finish = Option & { floor: string; speck: string; water: string; tile: string };

export const finishes: Finish[] = [
  { id: 'plaster', name: 'White plaster', blurb: 'Bright Caribbean blue water', floor: '#e9eef0', speck: '#c9d3d6', water: '#3fc3e0', tile: '#2f6f8f', swatch: 'linear-gradient(135deg,#bdeffa,#41c6e3)', price: { kind: 'perSqFt', basis: 'interior', amount: 6 } },
  { id: 'quartz-aqua', name: 'Aqua quartz', blurb: 'Vivid turquoise, durable', floor: '#b7d9dc', speck: '#7fb5bd', water: '#22b5c8', tile: '#2a6d82', swatch: 'linear-gradient(135deg,#9ee6ea,#11a9be)', price: { kind: 'perSqFt', basis: 'interior', amount: 9 } },
  { id: 'pebble-tahoe', name: 'Tahoe pebble', blurb: 'Natural lake blue-green', floor: '#8e9c98', speck: '#5c6965', water: '#2c9aa4', tile: '#3c5c5e', swatch: 'linear-gradient(135deg,#7cc7c4,#1f7f8a)', price: { kind: 'perSqFt', basis: 'interior', amount: 13 } },
  { id: 'pebble-midnight', name: 'Midnight pebble', blurb: 'Deep lagoon, reflective', floor: '#2f3a44', speck: '#151c22', water: '#1b5f7c', tile: '#1c2b38', swatch: 'linear-gradient(135deg,#3f86a6,#0f2d3f)', price: { kind: 'perSqFt', basis: 'interior', amount: 14 } },
  { id: 'glass-bead', name: 'Glass bead', blurb: 'Shimmering, smooth to the touch', floor: '#cfe3ea', speck: '#92b9c9', water: '#35a9d6', tile: '#1f5f86', swatch: 'linear-gradient(135deg,#cdeffc,#2c9fd4)', price: { kind: 'perSqFt', basis: 'interior', amount: 22 } },
];

/** Decking. `pattern` picks the procedural texture. */
export type Deck = Option & { base: string; alt: string; grout: string; pattern: 'tile' | 'plank' | 'concrete' | 'flag' | 'wood'; tile: [number, number] };

export const decks: Deck[] = [
  { id: 'travertine', name: 'Ivory travertine', blurb: 'Stays cool barefoot', base: '#e4d6bf', alt: '#d2bf9f', grout: '#cbb998', pattern: 'tile', tile: [2, 2], swatch: 'linear-gradient(135deg,#efe4d2,#cdb894)', price: { kind: 'perSqFt', basis: 'deck', amount: 28 } },
  { id: 'porcelain', name: 'Graphite porcelain', blurb: 'Large-format modern pavers', base: '#77797a', alt: '#6a6c6d', grout: '#5a5b5c', pattern: 'plank', tile: [4, 2], swatch: 'linear-gradient(135deg,#8d8f90,#5d5f60)', price: { kind: 'perSqFt', basis: 'deck', amount: 32 } },
  { id: 'concrete', name: 'Brushed concrete', blurb: 'Clean and budget friendly', base: '#cfcac1', alt: '#bdb8ae', grout: '#a9a49a', pattern: 'concrete', tile: [8, 8], swatch: 'linear-gradient(135deg,#dcd8d0,#b0aa9f)', price: { kind: 'perSqFt', basis: 'deck', amount: 12 } },
  { id: 'flagstone', name: 'Oklahoma flagstone', blurb: 'Natural, organic edges', base: '#b49c7a', alt: '#9a8160', grout: '#7b6a54', pattern: 'flag', tile: [3, 3], swatch: 'linear-gradient(135deg,#c8b18c,#8b7253)', price: { kind: 'perSqFt', basis: 'deck', amount: 30 } },
  { id: 'ipe', name: 'Ipe wood', blurb: 'Warm hardwood boards', base: '#8a5a3b', alt: '#74482d', grout: '#4a2d1c', pattern: 'wood', tile: [6, 0.5], swatch: 'linear-gradient(135deg,#a8714c,#5e3a24)', price: { kind: 'perSqFt', basis: 'deck', amount: 55 } },
];

export const spas: Option[] = [
  { id: 'none', name: 'No spa', price: { kind: 'none' } },
  { id: 'spillover', name: 'Spillover spa', blurb: 'Raised 12 in, spills into the pool', price: { kind: 'flat', amount: 17500 } },
  { id: 'grand', name: 'Grand raised spa', blurb: 'Raised 24 in, stacked stone, wide sheet', price: { kind: 'flat', amount: 26500 } },
];

export const ledges: Option[] = [
  { id: 'none', name: 'No ledge', blurb: 'Standard entry steps', price: { kind: 'none' } },
  { id: 'ledge', name: 'Tanning ledge', blurb: '9 in deep, fits loungers', price: { kind: 'flat', amount: 4800 } },
  { id: 'ledge-bubblers', name: 'Ledge + bubblers', blurb: 'Ledge with 3 bubblers', price: { kind: 'flat', amount: 6700 } },
];

export const features: (Option & { needs?: string })[] = [
  { id: 'sheer', name: 'Sheer descents', blurb: '3 water sheets from a raised wall', price: { kind: 'flat', amount: 9800 } },
  { id: 'rock', name: 'Rock waterfall', blurb: 'Boulders with a natural spill', price: { kind: 'flat', amount: 11500 } },
  { id: 'fire', name: 'Fire bowls', blurb: 'Pair of gas fire bowls', price: { kind: 'each', amount: 3900, unit: 'bowl' } },
  { id: 'jets', name: 'Deck jets', blurb: '4 arcing jets', price: { kind: 'each', amount: 850, unit: 'jet' } },
];

export type Light = Option & { color: string; cycle?: boolean };

export const lights: Light[] = [
  { id: 'white', name: 'White LED', blurb: 'Crisp clean glow', color: '#cfe9ff', price: { kind: 'each', amount: 650, unit: 'light' } },
  { id: 'warm', name: 'Warm white', blurb: 'Soft, resort feel', color: '#ffd9a0', price: { kind: 'each', amount: 650, unit: 'light' } },
  { id: 'color', name: 'Color changing', blurb: 'App-controlled color shows', color: '#7a5cff', cycle: true, price: { kind: 'each', amount: 900, unit: 'light' } },
];

/** Always-included lines (builder sets these). */
export const fixedLines: { name: string; amount: number }[] = [
  { name: 'Design, engineering & permits', amount: 4200 },
  { name: 'Equipment pad (pump, filter, salt system)', amount: 7800 },
];

export const pricingRules = {
  pool: { base: 26000, perSqFtWater: 95 },
  shapeMultiplier: { Rectangular: 1, Geometric: 1.06, Freeform: 1.1 } as Record<ShapeDef['family'], number>,
  deckWidth: 8, // ft of decking around the pool used for the deck area
  lightsPerFt: 1 / 14, // one pool light per 14 ft of perimeter
  minLights: 2,
  range: { low: 0.92, high: 1.12, roundTo: 500 },
};
