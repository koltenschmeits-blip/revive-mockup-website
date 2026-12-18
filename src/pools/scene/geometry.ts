// Turns pool outlines and depth profiles into Three.js geometry.
import * as THREE from 'three';
import { clipSlab, densify, depthAt, type Profile, type Pt } from '../shapes';

/** Flat shape in the XZ plane at height y. Holes are optional. UVs are in feet. */
export function flatShape(outer: Pt[], holes: Pt[][] = [], y = 0, faceDown = false): THREE.BufferGeometry {
  const shape = new THREE.Shape(outer.map((p) => new THREE.Vector2(p.x, -p.z)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, -p.z))));
  const g = new THREE.ShapeGeometry(shape, 1);
  g.rotateX(faceDown ? Math.PI / 2 : -Math.PI / 2);
  if (faceDown) g.scale(1, 1, -1);
  // uv = world x,z so tiled textures line up across meshes
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, y);
    uv[i * 2] = pos.getX(i);
    uv[i * 2 + 1] = pos.getZ(i);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Ring extruded upward between `outer` and `inner` (used for coping). */
export function extrudedRing(outer: Pt[], inner: Pt[], y0: number, y1: number, bevel = 0.04): THREE.BufferGeometry {
  const shape = new THREE.Shape(outer.map((p) => new THREE.Vector2(p.x, -p.z)));
  shape.holes.push(new THREE.Path(inner.map((p) => new THREE.Vector2(p.x, -p.z))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0 - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  // Extrusion runs along +z; rotate so it runs up +y (shape y = -z maps back to +z).
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0 + bevel, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
  g.computeVertexNormals();
  return g;
}

/** Pool floor following the depth profile: the outline is cut into slabs at each profile break. */
export function poolFloor(outline: Pt[], profile: Profile): THREE.BufferGeometry {
  const xs = profile.map((p) => p.x);
  const verts: number[] = [];
  for (let i = 1; i < xs.length; i++) {
    const slab = clipSlab(outline, xs[i - 1], xs[i]);
    if (slab.length < 3) continue;
    const contour = slab.map((p) => new THREE.Vector2(p.x, p.z));
    if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    for (const t of tris) {
      const tri = t.map((k) => new THREE.Vector3(contour[k].x, -depthAt(profile, contour[k].x), contour[k].y));
      const up = tri[1].clone().sub(tri[0]).cross(tri[2].clone().sub(tri[0])).y >= 0;
      for (const v of up ? tri : [tri[0], tri[2], tri[1]]) verts.push(v.x, v.y, v.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  const uv: number[] = [];
  for (let i = 0; i < verts.length; i += 3) uv.push(verts[i], verts[i + 2]);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/**
 * Pool walls, inward facing, from y = top down to y = bottom (a number) or the floor (profile).
 * UV u = distance along the edge, v = height.
 */
export function poolWalls(outline: Pt[], profile: Profile, top: number, bottom: number | null): THREE.BufferGeometry {
  const pts = densify(outline, 0.75, profile.map((p) => p.x));
  const n = pts.length;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  // edge normals (inward for a CCW outline is (-dz, dx))
  const en: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    en.push(new THREE.Vector2(-(b.z - a.z), b.x - a.x).normalize());
  }
  let u = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const prev = en[(i - 1 + n) % n], cur = en[i], next = en[(i + 1) % n];
    const na = prev.dot(cur) > 0.85 ? prev.clone().add(cur).normalize() : cur;
    const nb = next.dot(cur) > 0.85 ? next.clone().add(cur).normalize() : cur;
    const ba = bottom ?? -depthAt(profile, a.x);
    const bb = bottom ?? -depthAt(profile, b.x);
    if (ba >= top && bb >= top) { u += len; continue; }
    const quad = [
      [a.x, top, a.z, na, u, top], [a.x, Math.min(ba, top), a.z, na, u, ba], [b.x, Math.min(bb, top), b.z, nb, u + len, bb],
      [a.x, top, a.z, na, u, top], [b.x, Math.min(bb, top), b.z, nb, u + len, bb], [b.x, top, b.z, nb, u + len, top],
    ] as const;
    for (const [x, y, z, nn, uu, vv] of quad) {
      pos.push(x, y, z);
      nor.push(nn.x, 0, nn.y);
      uv.push(uu, vv);
    }
    u += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // make sure triangles face inward (toward the normal)
  fixWinding(g);
  return g;
}

/** Flip any triangle whose winding disagrees with its stored normal. */
export function fixWinding(g: THREE.BufferGeometry) {
  const p = g.attributes.position as THREE.BufferAttribute;
  const nr = g.attributes.normal as THREE.BufferAttribute;
  const uvA = g.attributes.uv as THREE.BufferAttribute | undefined;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const face = b.clone().sub(a).cross(c.clone().sub(a));
    nn.fromBufferAttribute(nr, i).add(new THREE.Vector3().fromBufferAttribute(nr, i + 1));
    if (face.dot(nn) < 0) {
      for (const attr of [p, nr, uvA].filter(Boolean) as THREE.BufferAttribute[]) {
        const s = attr.itemSize;
        for (let k = 0; k < s; k++) {
          const t = attr.array[(i + 1) * s + k];
          (attr.array as Float32Array)[(i + 1) * s + k] = attr.array[(i + 2) * s + k];
          (attr.array as Float32Array)[(i + 2) * s + k] = t;
        }
      }
    }
  }
}

/** Solid wall built along a polyline with per-point outward normals. */
export function wallAlong(line: Pt[], normals: Pt[], inset: number, thickness: number, y0: number, y1: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const push = (q: number[][], n: number[], uvs: number[][]) => {
    for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k]); nor.push(...n); uv.push(...uvs[k]); }
  };
  let s = 0;
  const inner = line.map((p, i) => ({ x: p.x - normals[i].x * inset, z: p.z - normals[i].z * inset }));
  const outer = line.map((p, i) => ({ x: p.x + normals[i].x * (thickness - inset), z: p.z + normals[i].z * (thickness - inset) }));
  for (let i = 0; i < line.length - 1; i++) {
    const len = Math.hypot(line[i + 1].x - line[i].x, line[i + 1].z - line[i].z);
    const nI = [-(normals[i].x + normals[i + 1].x) / 2, 0, -(normals[i].z + normals[i + 1].z) / 2];
    const nO = [-nI[0], 0, -nI[2]];
    const a = inner[i], b = inner[i + 1], c = outer[i], d = outer[i + 1];
    push([[a.x, y1, a.z], [a.x, y0, a.z], [b.x, y0, b.z], [b.x, y1, b.z]], nI, [[s, y1], [s, y0], [s + len, y0], [s + len, y1]]);
    push([[c.x, y1, c.z], [d.x, y1, d.z], [d.x, y0, d.z], [c.x, y0, c.z]], nO, [[s, y1], [s + len, y1], [s + len, y0], [s, y0]]);
    s += len;
  }
  // end caps
  for (const [i, sign] of [[0, -1], [line.length - 1, 1]] as const) {
    const j = sign < 0 ? 1 : line.length - 2;
    const dir = { x: line[i].x - line[j].x, z: line[i].z - line[j].z };
    const l = Math.hypot(dir.x, dir.z) || 1;
    const a = inner[i], c = outer[i];
    push([[a.x, y1, a.z], [c.x, y1, c.z], [c.x, y0, c.z], [a.x, y0, a.z]], [dir.x / l, 0, dir.z / l], [[0, y1], [thickness, y1], [thickness, y0], [0, y0]]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  fixWinding(g);
  return g;
}

/** Top slab along a polyline (wall cap), from inner-lip to outer edge. */
export function capAlong(line: Pt[], normals: Pt[], lipIn: number, out: number, y: number, h: number): THREE.BufferGeometry {
  const inner = line.map((p, i) => ({ x: p.x - normals[i].x * lipIn, z: p.z - normals[i].z * lipIn }));
  const outer = line.map((p, i) => ({ x: p.x + normals[i].x * out, z: p.z + normals[i].z * out })).reverse();
  return extrudedRingOpen([...inner, ...outer], y, y + h);
}

function extrudedRingOpen(poly: Pt[], y0: number, y1: number): THREE.BufferGeometry {
  const contour = poly.map((p) => new THREE.Vector2(p.x, -p.z));
  if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
  const shape = new THREE.Shape(contour);
  const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
  g.computeVertexNormals();
  return g;
}

/** Cross-section polygon of the pool along z = 0 (for the cutaway view). */
export function sectionProfile(x0: number, x1: number, profile: Profile, top: number): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [new THREE.Vector2(x0, top)];
  const xs = [x0, ...profile.map((p) => p.x).filter((x) => x > x0 && x < x1), x1];
  for (const x of xs) pts.push(new THREE.Vector2(x, -depthAt(profile, x)));
  pts.push(new THREE.Vector2(x1, top));
  return pts;
}
