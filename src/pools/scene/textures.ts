// Procedural textures drawn on canvas, so the demo needs no image downloads.
import * as THREE from 'three';
import type { Deck, Finish } from '../config';

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function hex(c: string) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(c: string, k: number, r = 0): string {
  const [R, G, B] = hex(c);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k + r)));
  return `rgb(${f(R)},${f(G)},${f(B)})`;
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, colors: string[], size: [number, number], rand: () => number, alpha = 1) {
  g.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(rand() * colors.length) | 0];
    const s = size[0] + rand() * (size[1] - size[0]);
    g.beginPath();
    g.ellipse(rand() * w, rand() * h, s, s * (0.6 + rand() * 0.6), rand() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

/** Soft multi-octave noise drawn by stacking blurred random fields. */
function cloudy(g: CanvasRenderingContext2D, w: number, h: number, color: string, alpha: number, rand: () => number, blobs = 260, size = [8, 40]) {
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = color;
  for (let i = 0; i < blobs; i++) {
    const r = size[0] + rand() * (size[1] - size[0]);
    const x = rand() * w, y = rand() * h;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, color);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    // draw wrapped so the texture tiles seamlessly
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) g.fillRect(x - r + dx, y - r + dy, r * 2, r * 2);
  }
  g.restore();
}

function finish(c: HTMLCanvasElement, repeatFt: number, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(1 / repeatFt, 1 / repeatFt);
  t.userData.ft = repeatFt;
  return t;
}

const cache = new Map<string, THREE.Texture>();
function cached(key: string, make: () => THREE.Texture) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key)!;
}

// ---------- Deck ----------

export function deckTexture(d: Deck): THREE.Texture {
  return cached('deck:' + d.id, () => {
    const S = 1024;
    const span = d.pattern === 'wood' ? 12 : d.pattern === 'concrete' ? 16 : 8; // feet covered by one canvas
    const px = S / span;
    const [c, g] = canvas(S);
    const rand = rng(d.id.length * 991 + 7);
    g.fillStyle = d.grout;
    g.fillRect(0, 0, S, S);
    if (d.pattern === 'tile' || d.pattern === 'plank') {
      const [tw, th] = d.tile;
      const rows = span / th, cols = span / tw;
      for (let r = 0; r < rows; r++) {
        const off = d.pattern === 'plank' && r % 2 ? tw / 2 : 0;
        for (let k = -1; k < cols + 1; k++) {
          const x = (k * tw + off) * px, y = r * th * px;
          const gap = d.pattern === 'plank' ? 2 : 3;
          const base = rand() < 0.3 ? d.alt : d.base;
          g.fillStyle = shade(base, 0.96 + rand() * 0.07);
          g.fillRect(x + gap / 2, y + gap / 2, tw * px - gap, th * px - gap);
          g.save();
          g.beginPath();
          g.rect(x + gap / 2, y + gap / 2, tw * px - gap, th * px - gap);
          g.clip();
          if (d.pattern === 'tile') {
            // travertine veining and pits
            for (let v = 0; v < 5; v++) {
              g.strokeStyle = shade(d.alt, 0.85 + rand() * 0.1);
              g.globalAlpha = 0.25;
              g.lineWidth = 1 + rand() * 3;
              g.beginPath();
              const yy = y + rand() * th * px;
              g.moveTo(x, yy);
              g.bezierCurveTo(x + tw * px * 0.3, yy + (rand() - 0.5) * 30, x + tw * px * 0.7, yy + (rand() - 0.5) * 30, x + tw * px, yy + (rand() - 0.5) * 20);
              g.stroke();
            }
            g.globalAlpha = 1;
            speckle(g, S, S, 0, [], [1, 2], rand);
            for (let p = 0; p < 26; p++) {
              g.fillStyle = shade(d.grout, 0.8);
              g.globalAlpha = 0.5;
              g.beginPath();
              g.ellipse(x + rand() * tw * px, y + rand() * th * px, 1 + rand() * 3, 0.6 + rand() * 1.5, 0, 0, 7);
              g.fill();
            }
            g.globalAlpha = 1;
          } else {
            cloudy(g, S, S, shade(d.base, 1.12), 0.05, rand, 4, [30, 90]);
          }
          g.restore();
        }
      }
      speckle(g, S, S, 9000, [shade(d.base, 1.1), shade(d.alt, 0.85)], [0.4, 1.2], rand, 0.35);
    } else if (d.pattern === 'concrete') {
      g.fillStyle = d.base;
      g.fillRect(0, 0, S, S);
      cloudy(g, S, S, shade(d.alt, 0.9), 0.08, rand, 220, [20, 80]);
      cloudy(g, S, S, shade(d.base, 1.1), 0.08, rand, 220, [10, 50]);
      // broom finish
      g.globalAlpha = 0.07;
      for (let i = 0; i < 1400; i++) {
        g.strokeStyle = rand() < 0.5 ? '#000' : '#fff';
        const y = rand() * S;
        g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + (rand() - 0.5) * 4); g.stroke();
      }
      g.globalAlpha = 1;
      // control joints every 8 ft
      g.strokeStyle = shade(d.grout, 0.7);
      g.lineWidth = 3;
      for (let k = 0; k <= span; k += 8) {
        g.beginPath(); g.moveTo(k * px, 0); g.lineTo(k * px, S); g.stroke();
        g.beginPath(); g.moveTo(0, k * px); g.lineTo(S, k * px); g.stroke();
      }
      speckle(g, S, S, 12000, ['#00000022', '#ffffff22'], [0.4, 1], rand);
    } else if (d.pattern === 'flag') {
      // Voronoi flagstones on a wrapped jittered grid
      const n = 7;
      const seeds: { x: number; y: number; c: string }[] = [];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) seeds.push({ x: ((i + 0.2 + rand() * 0.6) / n) * S, y: ((j + 0.2 + rand() * 0.6) / n) * S, c: shade(rand() < 0.5 ? d.base : d.alt, 0.88 + rand() * 0.24) });
      const img = g.createImageData(S, S);
      const cols = seeds.map((s) => hex(s.c.replace(/rgb\((\d+),(\d+),(\d+)\)/, (_, r, gg, b) => '#' + [r, gg, b].map((v: string) => (+v).toString(16).padStart(2, '0')).join(''))));
      const step = 2;
      for (let y = 0; y < S; y += step) {
        for (let x = 0; x < S; x += step) {
          let d1 = 1e9, d2 = 1e9, k1 = 0;
          for (let k = 0; k < seeds.length; k++) {
            let dx = Math.abs(x - seeds[k].x); dx = Math.min(dx, S - dx);
            let dy = Math.abs(y - seeds[k].y); dy = Math.min(dy, S - dy);
            const dd = dx * dx + dy * dy;
            if (dd < d1) { d2 = d1; d1 = dd; k1 = k; } else if (dd < d2) d2 = dd;
          }
          const edge = Math.sqrt(d2) - Math.sqrt(d1) < 7;
          const [R, G, B] = edge ? hex(d.grout) : cols[k1];
          for (let yy = 0; yy < step; yy++) for (let xx = 0; xx < step; xx++) {
            const i = ((y + yy) * S + x + xx) * 4;
            img.data[i] = R; img.data[i + 1] = G; img.data[i + 2] = B; img.data[i + 3] = 255;
          }
        }
      }
      g.putImageData(img, 0, 0);
      cloudy(g, S, S, '#000', 0.05, rand, 300, [6, 30]);
      speckle(g, S, S, 14000, ['#00000030', '#ffffff25'], [0.4, 1.3], rand);
    } else {
      // Ipe boards: 6 in wide, random lengths, grain
      const bw = 0.5 * px;
      for (let r = 0; r < S / bw; r++) {
        let x = -rand() * 4 * px;
        while (x < S) {
          const len = (4 + rand() * 6) * px;
          g.fillStyle = shade(rand() < 0.5 ? d.base : d.alt, 0.85 + rand() * 0.3);
          g.fillRect(x + 1, r * bw + 1.5, len - 2, bw - 3);
          g.save();
          g.beginPath(); g.rect(x + 1, r * bw + 1.5, len - 2, bw - 3); g.clip();
          g.globalAlpha = 0.18;
          for (let k = 0; k < 9; k++) {
            g.strokeStyle = rand() < 0.5 ? '#2a160b' : '#c08a62';
            g.lineWidth = 0.6 + rand();
            const yy = r * bw + rand() * bw;
            g.beginPath(); g.moveTo(x, yy);
            for (let s = 0; s <= 8; s++) g.lineTo(x + (len * s) / 8, yy + Math.sin(s * 1.3 + rand()) * 2);
            g.stroke();
          }
          g.restore();
          x += len;
        }
      }
    }
    const t = finish(c, span);
    return t;
  });
}

// ---------- Pool interior ----------

export function plasterTexture(f: Finish): THREE.Texture {
  return cached('plaster:' + f.id, () => {
    const S = 512;
    const [c, g] = canvas(S);
    const rand = rng(f.id.length * 31 + 3);
    g.fillStyle = f.floor;
    g.fillRect(0, 0, S, S);
    cloudy(g, S, S, f.speck, 0.12, rand, 160, [20, 70]);
    const pebble = f.id.startsWith('pebble') || f.id === 'glass-bead';
    speckle(g, S, S, pebble ? 26000 : 9000, [f.speck, shade(f.floor, 1.08), shade(f.speck, 0.8)], pebble ? [0.8, 2.2] : [0.4, 1], rand, pebble ? 0.85 : 0.35);
    return finish(c, 6);
  });
}

export function waterlineTileTexture(f: Finish): THREE.Texture {
  return cached('tile:' + f.id, () => {
    const S = 256;
    const [c, g] = canvas(S);
    const rand = rng(f.id.length * 77);
    g.fillStyle = '#cfd8dc';
    g.fillRect(0, 0, S, S);
    const n = 16; // 1x1 in mosaic on a 16 in canvas
    const s = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = shade(f.tile, 0.75 + rand() * 0.6, rand() * 14);
      g.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
    }
    return finish(c, 16 / 12);
  });
}

// ---------- Landscape ----------

export function grassTexture(): THREE.Texture {
  return cached('grass', () => {
    const S = 512;
    const [c, g] = canvas(S);
    const rand = rng(42);
    g.fillStyle = '#4f6e2c';
    g.fillRect(0, 0, S, S);
    cloudy(g, S, S, '#3c5a20', 0.25, rand, 200, [20, 80]);
    cloudy(g, S, S, '#6e8a3a', 0.18, rand, 200, [20, 70]);
    g.globalAlpha = 0.5;
    for (let i = 0; i < 40000; i++) {
      g.strokeStyle = ['#3d5a1f', '#5f7f33', '#79964a', '#2f4818'][(rand() * 4) | 0];
      const x = rand() * S, y = rand() * S;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rand() - 0.5) * 2, y - 2 - rand() * 4); g.stroke();
    }
    g.globalAlpha = 1;
    return finish(c, 6);
  });
}

export function hedgeTexture(): THREE.Texture {
  return cached('hedge', () => {
    const S = 512;
    const [c, g] = canvas(S);
    const rand = rng(9);
    g.fillStyle = '#1f3313';
    g.fillRect(0, 0, S, S);
    speckle(g, S, S, 16000, ['#2c4a1b', '#3b5e22', '#4d7329', '#18290e', '#5d8436'], [1.5, 4.5], rand, 0.9);
    return finish(c, 3);
  });
}

export function stoneTexture(): THREE.Texture {
  return cached('stone', () => {
    const S = 512;
    const [c, g] = canvas(S);
    const rand = rng(5);
    g.fillStyle = '#5b544b';
    g.fillRect(0, 0, S, S);
    // stacked ledgestone, 4 ft canvas
    const px = S / 4;
    let y = 0;
    while (y < S) {
      const h = (0.18 + rand() * 0.22) * px;
      let x = -rand() * px;
      while (x < S) {
        const w = (0.6 + rand() * 1.4) * px;
        g.fillStyle = shade(['#b9ab95', '#a39580', '#c9bca6', '#8f826f', '#d3c6b0'][(rand() * 5) | 0], 0.9 + rand() * 0.2);
        g.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
        g.fillStyle = 'rgba(0,0,0,0.12)';
        g.fillRect(x + 1.5, y + h - 4, w - 3, 2.5);
        x += w;
      }
      y += h;
    }
    speckle(g, S, S, 8000, ['#00000025', '#ffffff25'], [0.5, 1.2], rand);
    return finish(c, 4);
  });
}

export function stuccoTexture(): THREE.Texture {
  return cached('stucco', () => {
    const S = 256;
    const [c, g] = canvas(S);
    const rand = rng(11);
    g.fillStyle = '#ece7df';
    g.fillRect(0, 0, S, S);
    cloudy(g, S, S, '#d9d2c6', 0.15, rand, 120, [10, 40]);
    speckle(g, S, S, 5000, ['#00000014', '#ffffff30'], [0.4, 1.2], rand);
    return finish(c, 6);
  });
}

export function soilTexture(): THREE.Texture {
  return cached('soil', () => {
    const S = 256;
    const [c, g] = canvas(S);
    const rand = rng(13);
    g.fillStyle = '#6b5440';
    g.fillRect(0, 0, S, S);
    cloudy(g, S, S, '#4f3c2c', 0.3, rand, 140, [8, 30]);
    speckle(g, S, S, 3000, ['#8a735c', '#3c2d20', '#a08a70'], [0.6, 2.4], rand, 0.8);
    return finish(c, 4);
  });
}

/** Palm frond leaflet card with alpha. */
export function frondTexture(): THREE.Texture {
  return cached('frond', () => {
    const [c, g] = canvas(256, 512);
    g.clearRect(0, 0, 256, 512);
    g.strokeStyle = '#3f5a22';
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(128, 512); g.lineTo(128, 0); g.stroke();
    for (let y = 20; y < 500; y += 9) {
      const len = 118 * Math.sin((y / 512) * Math.PI) + 10;
      for (const s of [-1, 1]) {
        g.strokeStyle = ['#3d6b22', '#4f7f2b', '#5d8c34', '#33591c'][(y / 9) % 4 | 0];
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(128, y);
        g.quadraticCurveTo(128 + s * len * 0.6, y - 10, 128 + s * len, y + 18);
        g.stroke();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

export function fabricTexture(color: string): THREE.Texture {
  return cached('fabric:' + color, () => {
    const S = 128;
    const [c, g] = canvas(S);
    const rand = rng(3);
    g.fillStyle = color;
    g.fillRect(0, 0, S, S);
    g.globalAlpha = 0.06;
    for (let i = 0; i < S; i += 2) {
      g.fillStyle = rand() < 0.5 ? '#000' : '#fff';
      g.fillRect(0, i, S, 1);
      g.fillRect(i, 0, 1, S);
    }
    return finish(c, 1);
  });
}
