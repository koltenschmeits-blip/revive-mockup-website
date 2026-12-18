// Pool outlines and depth profiles. Units are feet.
// x runs along the pool's length (shallow end at -x), z runs along its width (+z is the back, toward the house).

export type Pt = { x: number; z: number };

export type ShapeId = 'linea' | 'marbella' | 'costa' | 'laguna' | 'sierra' | 'athena' | 'corsa' | 'cove';

const TAU = Math.PI * 2;

function arc(cx: number, cz: number, r: number, a0: number, a1: number, n: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r });
  }
  return out;
}

function roundedRect(L: number, W: number, r: number): Pt[] {
  const hx = L / 2, hz = W / 2;
  r = Math.min(r, hx, hz);
  return [
    ...arc(hx - r, -hz + r, r, -Math.PI / 2, 0, 6),
    ...arc(hx - r, hz - r, r, 0, Math.PI / 2, 6),
    ...arc(-hx + r, hz - r, r, Math.PI / 2, Math.PI, 6),
    ...arc(-hx + r, -hz + r, r, Math.PI, Math.PI * 1.5, 6),
  ];
}

/** Outline generators. Every outline is counter-clockwise in (x, z) and centered near the origin. */
export const outlines: Record<ShapeId, (L: number, W: number) => Pt[]> = {
  linea: (L, W) => roundedRect(L, W, 0.25),
  corsa: (L, W) => roundedRect(L, W, 0.25),
  cove: (L, W) => roundedRect(L, W, Math.min(L, W) * 0.22),
  athena: (L, W) => {
    const hx = L / 2, hz = W / 2, c = Math.min(L, W) * 0.2;
    return [
      { x: -hx + c, z: -hz }, { x: hx - c, z: -hz }, { x: hx, z: -hz + c }, { x: hx, z: hz - c },
      { x: hx - c, z: hz }, { x: -hx + c, z: hz }, { x: -hx, z: hz - c }, { x: -hx, z: -hz + c },
    ];
  },
  marbella: (L, W) => {
    // Rectangle with a Roman (bowed) end on each short side.
    const hz = W / 2, s = W * 0.32, bx = L / 2 - s;
    const r = (s * s + hz * hz) / (2 * s); // circle through the corners and the tip
    const a = Math.asin(hz / r);
    const right = arc(L / 2 - r, 0, r, -a, a, 16);
    const left = arc(-L / 2 + r, 0, r, Math.PI - a, Math.PI + a, 16);
    return [{ x: -bx, z: -hz }, { x: bx, z: -hz }, ...right.slice(1, -1), { x: bx, z: hz }, { x: -bx, z: hz }, ...left.slice(1, -1)];
  },
  costa: (L, W) => {
    // Lagoon freeform: an ellipse with a soft waist and lobes.
    const pts: Pt[] = [];
    const n = 72;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * TAU;
      const rr = 1 + 0.07 * Math.sin(2 * t + 0.6) + 0.05 * Math.cos(3 * t);
      const waist = 1 - 0.16 * Math.exp(-Math.pow(Math.sin(t) - 1, 2) * 6) * Math.exp(-Math.pow(Math.cos(t) + 0.1, 2) * 8);
      pts.push({ x: (L / 2) * Math.cos(t) * rr * 0.96, z: (W / 2) * Math.sin(t) * rr * waist * 0.94 });
    }
    return pts;
  },
  laguna: (L, W) => {
    // Kidney: an ellipse with a bite out of the front (camera) side.
    const pts: Pt[] = [];
    const n = 72;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * TAU;
      let z = (W / 2) * Math.sin(t);
      const front = Math.max(0, -Math.sin(t));
      z += front * (W / 2) * 0.42 * Math.exp(-Math.pow(Math.cos(t) - 0.05, 2) / 0.09);
      pts.push({ x: (L / 2) * Math.cos(t), z });
    }
    return pts;
  },
  sierra: (L, W) => {
    // L-shape: a long swimming body along the front with a play leg at the deep end.
    const hx = L / 2, hz = W / 2;
    const mainW = W * 0.58, leg = Math.max(8, L * 0.34);
    return [
      { x: -hx, z: -hz }, { x: hx, z: -hz }, { x: hx, z: hz }, { x: hx - leg, z: hz },
      { x: hx - leg, z: -hz + mainW }, { x: -hx, z: -hz + mainW },
    ];
  },
};

export function area(p: Pt[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i].x * q.z - q.x * p[i].z;
  }
  return a / 2;
}

export function perimeter(p: Pt[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) s += Math.hypot(p[(i + 1) % p.length].x - p[i].x, p[(i + 1) % p.length].z - p[i].z);
  return s;
}

export function bounds(p: Pt[]) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const q of p) {
    minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
    minZ = Math.min(minZ, q.z); maxZ = Math.max(maxZ, q.z);
  }
  return { minX, maxX, minZ, maxZ };
}

/** Outward offset with mitered corners (outline must be CCW). */
export function offset(p: Pt[], d: number): Pt[] {
  const n = p.length;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const n1 = norm({ x: b.z - a.z, z: -(b.x - a.x) });
    const n2 = norm({ x: c.z - b.z, z: -(c.x - b.x) });
    const m = norm({ x: n1.x + n2.x, z: n1.z + n2.z });
    const k = Math.min(2.5, 1 / Math.max(0.2, m.x * n1.x + m.z * n1.z));
    out.push({ x: b.x + m.x * d * k, z: b.z + m.z * d * k });
  }
  return out;
}

function norm(v: Pt): Pt {
  const l = Math.hypot(v.x, v.z) || 1;
  return { x: v.x / l, z: v.z / l };
}

/** Inserts points so no edge is longer than maxLen and every x in `cuts` lands on a vertex. */
export function densify(p: Pt[], maxLen: number, cuts: number[] = []): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    const ts: number[] = [];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(len / maxLen));
    for (let s = 1; s < steps; s++) ts.push(s / steps);
    if (Math.abs(b.x - a.x) > 1e-6) {
      for (const cx of cuts) {
        const t = (cx - a.x) / (b.x - a.x);
        if (t > 1e-4 && t < 1 - 1e-4) ts.push(t);
      }
    }
    ts.sort((u, v) => u - v);
    out.push(a);
    let last = 0;
    for (const t of ts) {
      if (t - last < 1e-4) continue;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      last = t;
    }
  }
  return out;
}

/** Clips a polygon to the vertical slab x0 <= x <= x1 (Sutherland–Hodgman; the slab is convex). */
export function clipSlab(p: Pt[], x0: number, x1: number): Pt[] {
  const clip = (poly: Pt[], keep: (q: Pt) => boolean, cutX: number) => {
    const out: Pt[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const ia = keep(a), ib = keep(b);
      if (ia) out.push(a);
      if (ia !== ib) {
        const t = (cutX - a.x) / (b.x - a.x);
        out.push({ x: cutX, z: a.z + (b.z - a.z) * t });
      }
    }
    return out;
  };
  let r = clip(p, (q) => q.x >= x0, x0);
  r = clip(r, (q) => q.x <= x1, x1);
  return r;
}

/** Where the pool edge crosses the line z = zLine: returns [minX, maxX] of the crossings. */
export function spanAtZ(p: Pt[], zLine = 0): [number, number] {
  const xs: number[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    if ((a.z - zLine) * (b.z - zLine) <= 0 && a.z !== b.z) xs.push(a.x + ((zLine - a.z) / (b.z - a.z)) * (b.x - a.x));
  }
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : [0, 0];
}

/** Where the pool edge crosses the line x = xLine: returns [minZ, maxZ]. */
export function spanAtX(p: Pt[], xLine = 0): [number, number] {
  const zs: number[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    if ((a.x - xLine) * (b.x - xLine) <= 0 && a.x !== b.x) zs.push(a.z + ((xLine - a.x) / (b.x - a.x)) * (b.z - a.z));
  }
  return zs.length ? [Math.min(...zs), Math.max(...zs)] : [0, 0];
}

export function svgPath(p: Pt[], size = 100, pad = 8): string {
  const b = bounds(p);
  const s = (size - pad * 2) / Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  const ox = (size - (b.maxX - b.minX) * s) / 2, oz = (size - (b.maxZ - b.minZ) * s) / 2;
  // SVG y grows downward; flip z so the back of the pool is at the top.
  return p.map((q, i) => `${i ? 'L' : 'M'}${(ox + (q.x - b.minX) * s).toFixed(1)} ${(oz + (b.maxZ - q.z) * s).toFixed(1)}`).join('') + 'Z';
}

// ---------- Depth profile ----------

export type Profile = { x: number; d: number }[];

export type ProfileOpts = { ledge: boolean; shallow: number; deep: number; flat?: boolean };

export const LEDGE_DEPTH = 0.8;
export const WATER_Y = -0.35;

/** Piecewise-linear depth along x: tanning ledge, entry steps, shallow end, slope, deep end. */
export function makeProfile(p: Pt[], o: ProfileOpts): Profile {
  const { minX, maxX } = bounds(p);
  const L = maxX - minX;
  const pts: Profile = [];
  let x = minX;
  let d = 0;
  const riser = 0.05;
  if (o.ledge) {
    const len = Math.min(7.5, Math.max(4, L * 0.22));
    pts.push({ x, d: LEDGE_DEPTH });
    x += len;
    pts.push({ x, d: LEDGE_DEPTH });
    d = LEDGE_DEPTH;
  } else {
    pts.push({ x, d: 1.0 });
    d = 1.0;
    x += 1.25;
    pts.push({ x, d });
  }
  const target = o.flat ? o.deep : o.shallow;
  const stepsN = Math.max(1, Math.round((target - d) / 0.85));
  const tread = 1.25;
  for (let i = 1; i <= stepsN; i++) {
    const nd = d + ((target - d) * 1) / (stepsN - i + 1);
    pts.push({ x: x + riser, d: nd });
    d = nd;
    x += tread;
    if (i < stepsN) pts.push({ x, d });
  }
  if (o.flat) {
    pts.push({ x: maxX, d: o.deep });
    return pts;
  }
  const slopeStart = Math.max(x + 2, minX + L * 0.52);
  const slopeEnd = Math.max(slopeStart + 3, minX + L * 0.8);
  pts.push({ x: Math.min(slopeStart, maxX - 4), d: o.shallow });
  pts.push({ x: Math.min(slopeEnd, maxX - 1), d: o.deep });
  pts.push({ x: maxX, d: o.deep });
  return pts.filter((q, i, a) => i === 0 || q.x > a[i - 1].x + 1e-4);
}

export function depthAt(pr: Profile, x: number): number {
  if (x <= pr[0].x) return pr[0].d;
  for (let i = 1; i < pr.length; i++) {
    if (x <= pr[i].x) {
      const a = pr[i - 1], b = pr[i];
      return a.d + ((x - a.x) / (b.x - a.x)) * (b.d - a.d);
    }
  }
  return pr[pr.length - 1].d;
}
