// Builds the pool and its features for one design.
import * as THREE from 'three';
import { decks, finishes, lights } from '../config';
import { FEATURE_QTY, geometryOf, type Design } from '../design';
import { bounds, densify, depthAt, LEDGE_DEPTH, offset, spanAtX, spanAtZ, WATER_Y, type Pt } from '../shapes';
import { YARD, buildFurniture, type Shared } from './backyard';
import { capAlong, extrudedRing, flatShape, poolFloor, poolWalls, sectionProfile, wallAlong } from './geometry';
import { deckTexture, plasterTexture, rng, soilTexture, stoneTexture, waterlineTileTexture } from './textures';
import { makeWaterMaterial, MAX_BUBBLERS, patchUnderwater, type WaterUniforms } from './water';

export type PoolShared = Shared & {
  uCaustic: THREE.IUniform; uPoolLight: THREE.IUniform; uPoolLightColor: THREE.IUniform;
};

export type BuiltPool = {
  group: THREE.Group;
  waterMeshes: THREE.Mesh[];
  frontOnly: THREE.Object3D[];
  clipMats: THREE.Material[];
  cutaway: THREE.Group;
  labels: { text: string; pos: THREE.Vector3 }[];
  fires: { light: THREE.PointLight }[];
  lightColor: THREE.Color;
  lightCycle: boolean;
  center: THREE.Vector3;
  size: number;
  dispose: () => void;
};

function sheetMaterial(shared: PoolShared, water: THREE.Color) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uMotion: shared.uMotion, uNight: shared.uNight, uPoolLight: shared.uPoolLight, uPoolLightColor: shared.uPoolLightColor, uTint: { value: water.clone() } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    clipping: true,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      #include <clipping_planes_pars_vertex>
      void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <clipping_planes_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <clipping_planes_pars_fragment>
      uniform float uTime; uniform float uMotion; uniform float uNight; uniform float uPoolLight; uniform vec3 uPoolLightColor; uniform vec3 uTint;
      varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        #include <clipping_planes_fragment>
        float t = uTime * uMotion;
        float streak = n(vec2(vUv.x * 38.0, vUv.y * 3.0 + t * 5.0)) * 0.6 + n(vec2(vUv.x * 90.0, vUv.y * 7.0 + t * 8.0)) * 0.4;
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        float a = (0.38 + 0.45 * streak) * edge * (0.65 + 0.35 * (1.0 - vUv.y));
        vec3 day = mix(vec3(0.92, 0.97, 1.0), uTint, 0.35);
        vec3 col = mix(day, uTint * 0.3 + uPoolLightColor * 0.45 * uPoolLight, uNight * 0.85) + streak * 0.08;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function foamMaterial(shared: PoolShared) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uMotion: shared.uMotion, uNight: shared.uNight },
    transparent: true, depthWrite: false, clipping: true,
    vertexShader: /* glsl */ `varying vec2 vUv;
      #include <clipping_planes_pars_vertex>
      void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <clipping_planes_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <clipping_planes_pars_fragment>
      uniform float uTime; uniform float uMotion; uniform float uNight; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        #include <clipping_planes_fragment>
        vec2 c = vUv - 0.5;
        float r = length(c * vec2(1.0, 1.6)) * 2.0;
        float t = uTime * uMotion;
        float f = n(c * 18.0 + vec2(t * 1.3, -t)) * n(c * 40.0 - t * 2.0);
        float a = smoothstep(1.0, 0.2, r) * (0.25 + f * 1.1);
        gl_FragColor = vec4(vec3(0.95) * (1.0 - uNight * 0.6), clamp(a, 0.0, 0.85));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function flameMaterial(shared: PoolShared) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uMotion: shared.uMotion },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, clipping: true,
    vertexShader: /* glsl */ `varying vec2 vUv;
      #include <clipping_planes_pars_vertex>
      void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <clipping_planes_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <clipping_planes_pars_fragment>
      uniform float uTime; uniform float uMotion; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        #include <clipping_planes_fragment>
        float t = uTime * uMotion;
        vec2 p = vUv;
        float turb = n(vec2(p.x * 5.0, p.y * 4.0 - t * 3.5)) * 0.5 + n(vec2(p.x * 11.0, p.y * 9.0 - t * 6.0)) * 0.3;
        float w = (1.0 - p.y) * 0.42 + 0.04;
        float d = abs(p.x - 0.5 + (turb - 0.4) * 0.25 * p.y);
        float shape = smoothstep(w, w * 0.2, d) * smoothstep(1.0, 0.25, p.y + turb * 0.35) * smoothstep(0.0, 0.08, p.y);
        vec3 col = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.85, 0.45), shape) * shape * 1.6;
        gl_FragColor = vec4(col, shape);
      }`,
  });
}

function jetMaterial(shared: PoolShared) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uMotion: shared.uMotion, uNight: shared.uNight, uPoolLightColor: shared.uPoolLightColor, uScale: { value: 300 } },
    transparent: true, depthWrite: false, clipping: true,
    vertexShader: /* glsl */ `
      attribute vec3 aFrom; attribute vec3 aTo; attribute float aPhase; attribute float aJit;
      uniform float uTime; uniform float uMotion; uniform float uScale;
      varying float vA;
      #include <clipping_planes_pars_vertex>
      void main(){
        float s = fract(aPhase + uTime * uMotion * 0.45);
        vec3 p = mix(aFrom, aTo, s);
        p.y += 4.0 * 2.6 * s * (1.0 - s);
        p.x += aJit * 0.06; p.z += aJit * 0.04;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = uScale * (0.05 + 0.03 * aJit) / -mvPosition.z;
        vA = smoothstep(0.0, 0.08, s) * smoothstep(1.0, 0.9, s);
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <clipping_planes_pars_fragment>
      uniform float uNight; uniform vec3 uPoolLightColor; varying float vA;
      void main(){
        #include <clipping_planes_fragment>
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, d) * vA * 0.75;
        vec3 col = mix(vec3(0.92, 0.97, 1.0), uPoolLightColor * 0.7 + 0.1, uNight * 0.8);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

let glowTex: THREE.Texture | null = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.5)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

/** Curved sheet of falling water. */
function sheetGeometry(origin: THREE.Vector3, tangent: THREE.Vector3, inward: THREE.Vector3, width: number, yBottom: number, reach: number) {
  const segs = 12;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const s = i / segs;
    const out = inward.clone().multiplyScalar(reach * Math.sqrt(s) * 0.9 + 0.05);
    const y = origin.y + (yBottom - origin.y) * s * s;
    for (const side of [-0.5, 0.5]) {
      const p = origin.clone().add(tangent.clone().multiplyScalar(side * width)).add(out);
      pos.push(p.x, y, p.z);
      uv.push(side + 0.5, 1 - s);
    }
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function buildPool(d: Design, shared: PoolShared, waterU: WaterUniforms): BuiltPool {
  const g = geometryOf(d);
  const { outline, profile } = g;
  const b = bounds(outline);
  const group = new THREE.Group();
  const waterMeshes: THREE.Mesh[] = [];
  const frontOnly: THREE.Object3D[] = [];
  const clipMats: THREE.Material[] = [];
  const labels: BuiltPool['labels'] = [];
  const fires: BuiltPool['fires'] = [];
  const fin = finishes.find((f) => f.id === d.finish)!;
  const deck = decks.find((x) => x.id === d.deck)!;
  const light = lights.find((x) => x.id === d.light)!;
  const rand = rng(7 + d.L * 13 + d.W);
  const bubblers: THREE.Vector3[] = [];
  const add = <T extends THREE.Object3D>(o: T, shadow: 'cast' | 'receive' | 'both' | 'none' = 'both'): T => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = shadow === 'cast' || shadow === 'both';
      o.receiveShadow = shadow === 'receive' || shadow === 'both';
    }
    group.add(o);
    return o;
  };
  const mat = <M extends THREE.Material>(m: M): M => { clipMats.push(m); return m; };

  // ---------- Deck and coping ----------
  const deckTex = deckTexture(deck);
  const deckMat = mat(new THREE.MeshStandardMaterial({ map: deckTex, bumpMap: deckTex, bumpScale: 0.6, roughness: deck.pattern === 'wood' ? 0.7 : 0.88 }));
  const copingOuter = offset(outline, 1.1);
  const deckRect: Pt[] = [{ x: YARD.deckMinX, z: YARD.deckMinZ }, { x: YARD.deckMaxX, z: YARD.deckMinZ }, { x: YARD.deckMaxX, z: YARD.houseZ }, { x: YARD.deckMinX, z: YARD.houseZ }];
  add(new THREE.Mesh(flatShape(deckRect, [copingOuter], 0), deckMat), 'receive');
  // deck edge band against the lawn
  const edgeMat = mat(new THREE.MeshStandardMaterial({ color: '#d9d2c4', roughness: 0.9 }));
  const edge = new THREE.Mesh(new THREE.BoxGeometry(YARD.deckMaxX - YARD.deckMinX + 1, 0.5, 0.8), edgeMat);
  edge.position.set(0, -0.2, YARD.deckMinZ - 0.35);
  add(edge, 'receive');
  const copingMat = mat(new THREE.MeshStandardMaterial({ map: deckTexture(decks[0]), color: deck.id === 'travertine' ? '#ffffff' : '#f3eee6', roughness: 0.8 }));
  add(new THREE.Mesh(extrudedRing(copingOuter, outline, -0.02, 0.16, 0.05), copingMat));

  // ---------- Interior ----------
  const shUnder = { uTime: shared.uTime, uCaustic: shared.uCaustic, uPoolLight: shared.uPoolLight, uPoolLightColor: shared.uPoolLightColor, uMotion: shared.uMotion };
  const plaster = plasterTexture(fin);
  const interiorMat = mat(new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.75 }));
  patchUnderwater(interiorMat, shUnder, WATER_Y);
  const tileMat = mat(new THREE.MeshStandardMaterial({ map: waterlineTileTexture(fin), roughness: 0.25, metalness: 0.05 }));
  patchUnderwater(tileMat, shUnder, WATER_Y);
  add(new THREE.Mesh(poolFloor(outline, profile), interiorMat), 'receive');
  add(new THREE.Mesh(poolWalls(outline, profile, -0.6, null), interiorMat), 'receive');
  add(new THREE.Mesh(poolWalls(outline, profile, 0, -0.6), tileMat), 'receive');

  // ---------- Water ----------
  const water = new THREE.Mesh(flatShape(outline, [], WATER_Y), makeWaterMaterial(waterU));
  clipMats.push(water.material as THREE.Material);
  add(water, 'none');
  waterMeshes.push(water);

  // ---------- Tanning ledge, bubblers ----------
  let ledgeInfo: { x0: number; x1: number; zSpan: [number, number]; y: number } | null = null;
  if (d.ledge !== 'none' && !g.shape.flat) {
    const x0 = profile[0].x, x1 = profile[1].x;
    const zs = spanAtX(outline, (x0 + x1) / 2 + 0.6);
    ledgeInfo = { x0, x1, zSpan: [zs[0] + 1.6, zs[1] - 1.6], y: -LEDGE_DEPTH };
    labels.push({ text: 'Tanning ledge · 9 in', pos: new THREE.Vector3((x0 + x1) / 2, -LEDGE_DEPTH, 0) });
    if (d.ledge === 'ledge-bubblers') {
      const ringMat = mat(new THREE.MeshStandardMaterial({ color: '#f4f6f6', roughness: 0.4 }));
      const bx = x1 - 1.1;
      const zz = spanAtX(outline, bx);
      for (let i = 0; i < 3; i++) {
        const z = zz[0] + ((zz[1] - zz[0]) * (i + 1)) / 4;
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.06, 16), ringMat);
        ring.position.set(bx, -LEDGE_DEPTH + 0.03, z);
        add(ring, 'none');
        bubblers.push(new THREE.Vector3(bx, z, 1));
      }
    }
  }

  // ---------- Pool lights (glow dots on the walls) ----------
  const nLights = Math.max(2, Math.round(g.perimeter / 14));
  const dense = densify(outline, 0.5);
  const lightGlowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(light.color), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });
  const glowSprites: THREE.Sprite[] = [];
  {
    const per: number[] = [0];
    for (let i = 1; i < dense.length; i++) per.push(per[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].z - dense[i - 1].z));
    const total = per[per.length - 1];
    for (let k = 0; k < nLights; k++) {
      const target = ((k + 0.5) / nLights) * total;
      let i = per.findIndex((v) => v >= target);
      if (i < 1) i = 1;
      const a = dense[i - 1], c = dense[i % dense.length];
      if (ledgeInfo && a.x < ledgeInfo.x1 + 0.5) continue;
      const nIn = new THREE.Vector2(-(c.z - a.z), c.x - a.x).normalize();
      const dep = depthAt(profile, a.x);
      const sp = new THREE.Sprite(lightGlowMat);
      sp.position.set(a.x + nIn.x * 0.15, -Math.min(1.6, dep * 0.55), a.z + nIn.y * 0.15);
      sp.scale.setScalar(2.4);
      group.add(sp);
      glowSprites.push(sp);
      if (sp.position.z < 0) frontOnly.push(sp);
    }
  }

  // ---------- Spa ----------
  const [xl, xr] = spanAtZ(outline, 0);
  let spaCx = Infinity;
  if (d.spa !== 'none') {
    const R = 4.3, Ri = 3.65;
    const h = d.spa === 'grand' ? 2.0 : 1.0;
    const cx = xr + R - 1.35;
    spaCx = cx;
    const dep = depthAt(profile, xr) + 0.2;
    const outerMat = mat(new THREE.MeshStandardMaterial({ map: d.spa === 'grand' ? stoneTexture() : waterlineTileTexture(fin), roughness: d.spa === 'grand' ? 0.95 : 0.3 }));
    if (d.spa !== 'grand') patchUnderwater(outerMat, shUnder, WATER_Y);
    const outerGeo = new THREE.CylinderGeometry(R, R, h + dep, 64, 1, true);
    // uv in feet so the texture isn't stretched
    const ou = outerGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < ou.count; i++) ou.setXY(i, ou.getX(i) * Math.PI * 2 * R, ou.getY(i) * (h + dep));
    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.position.set(cx, (h - dep) / 2, 0);
    add(outer);
    const spaInterior = mat(new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.75, side: THREE.BackSide }));
    patchUnderwater(spaInterior, shUnder, h - 0.2);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(Ri, Ri, h - 0.2, 64, 1, true), spaInterior);
    inner.position.set(cx, 0.2 + (h - 0.2) / 2, 0);
    add(inner, 'receive');
    const floorMat = mat(new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.75 }));
    patchUnderwater(floorMat, shUnder, h - 0.2);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(Ri, 48), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0.2, 0);
    add(floor, 'receive');
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.15, R + 0.15, 0.18, 64, 1, true), copingMat);
    cap.position.set(cx, h + 0.09, 0);
    // hollow the cap by drawing the spa water over it
    add(cap);
    const spaU = { ...waterU, uExtraDepth: { value: 2.4 } } as WaterUniforms;
    const spaWater = new THREE.Mesh(new THREE.CircleGeometry(Ri, 48), makeWaterMaterial(spaU));
    clipMats.push(spaWater.material as THREE.Material);
    spaWater.rotation.x = -Math.PI / 2;
    spaWater.position.set(cx, h - 0.2 + 0.0, 0);
    spaWater.renderOrder = 2;
    add(spaWater, 'none');
    waterMeshes.push(spaWater);
    // inner cap ring (covers the solid cap top inside the spa)
    const innerRim = new THREE.Mesh(new THREE.RingGeometry(Ri - 0.02, R + 0.15, 64), copingMat);
    innerRim.rotation.x = -Math.PI / 2;
    innerRim.position.set(cx, h + 0.185, 0);
    add(innerRim, 'receive');
    cap.scale.set(1, 1, 1);
    // spillover sheet toward the pool (-x)
    const arc = d.spa === 'grand' ? 0.75 : 0.5;
    const sheetGeo = new THREE.CylinderGeometry(R + 0.2, R + 0.75, h - WATER_Y, 32, 8, true, Math.PI * 1.5 - arc, arc * 2);
    const su = sheetGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < su.count; i++) su.setXY(i, su.getX(i), su.getY(i));
    const sheet = new THREE.Mesh(sheetGeo, mat(sheetMaterial(shared, new THREE.Color(fin.water))));
    sheet.position.set(cx, (h + WATER_Y) / 2, 0);
    sheet.renderOrder = 3;
    add(sheet, 'none');
    bubblers.push(new THREE.Vector3(cx - R - 0.4, 0, 1));
    bubblers.push(new THREE.Vector3(cx, 0, 1));
    // spa light
    const sp = new THREE.Sprite(lightGlowMat);
    sp.position.set(cx - Ri + 0.2, 0.6, 0);
    sp.scale.setScalar(1.8);
    group.add(sp);
    glowSprites.push(sp);
  }

  // ---------- Raised wall with sheer descents ----------
  const stone = stoneTexture();
  const stoneMat = mat(new THREE.MeshStandardMaterial({ map: stone, roughness: 0.95, bumpMap: stone, bumpScale: 1.2 }));
  const foamMat = mat(foamMaterial(shared));
  const addFoam = (x: number, z: number, s: number) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(s, s), foamMat);
    f.rotation.x = -Math.PI / 2;
    f.position.set(x, WATER_Y + 0.02, z);
    f.renderOrder = 3;
    add(f, 'none');
  };
  let wallEnds: THREE.Vector3[] = [];
  if (d.features.includes('sheer')) {
    const pts = densify(outline, 0.8);
    const n = pts.length;
    const cand: { p: Pt; nrm: Pt }[][] = [];
    let run: { p: Pt; nrm: Pt }[] = [];
    const midX = (b.minX + b.maxX) / 2;
    for (let k = 0; k < n * 2; k++) {
      const i = k % n;
      const a = pts[(i - 1 + n) % n], c = pts[(i + 1) % n];
      const nrm = { x: c.z - a.z, z: -(c.x - a.x) };
      const l = Math.hypot(nrm.x, nrm.z) || 1;
      nrm.x /= l; nrm.z /= l;
      const ok = nrm.z > 0.62 && Math.abs(pts[i].x - midX) < (b.maxX - b.minX) * 0.36 && pts[i].x < spaCx - 5.5;
      if (ok) run.push({ p: pts[i], nrm });
      else if (run.length) { cand.push(run); run = []; }
      if (k >= n && !ok && !run.length) break;
    }
    if (run.length) cand.push(run);
    const best = cand.sort((u, v) => v.length - u.length)[0];
    if (best && best.length >= 5) {
      const line = best.map((q) => q.p), nrms = best.map((q) => q.nrm);
      const H = 2.3;
      add(new THREE.Mesh(wallAlong(line, nrms, 0.02, 1.4, -0.6, H), stoneMat));
      add(new THREE.Mesh(capAlong(line, nrms, 0.3, 1.55, H, 0.2), copingMat));
      const sheetMat = mat(sheetMaterial(shared, new THREE.Color(fin.water)));
      const total = line.length - 1;
      for (const f of [0.22, 0.5, 0.78]) {
        const i = Math.round(f * total);
        const p = line[i], nrm = nrms[i];
        const tan = new THREE.Vector3(line[Math.min(total, i + 1)].x - line[Math.max(0, i - 1)].x, 0, line[Math.min(total, i + 1)].z - line[Math.max(0, i - 1)].z).normalize();
        const inward = new THREE.Vector3(-nrm.x, 0, -nrm.z);
        const width = Math.min(2.6, (line.length * 0.8) / 5);
        const origin = new THREE.Vector3(p.x, H - 0.25, p.z).add(inward.clone().multiplyScalar(0.3));
        const sh = new THREE.Mesh(sheetGeometry(origin, tan, inward, width, WATER_Y, 0.85), sheetMat);
        sh.renderOrder = 3;
        add(sh, 'none');
        const land = origin.clone().add(inward.clone().multiplyScalar(0.85));
        addFoam(land.x, land.z, width * 1.3);
        bubblers.push(new THREE.Vector3(land.x, land.z, 1));
      }
      const e0 = line[0], e1 = line[line.length - 1];
      wallEnds = [new THREE.Vector3(e0.x + nrms[0].x * 0.7, H + 0.2, e0.z + nrms[0].z * 0.7), new THREE.Vector3(e1.x + nrms[nrms.length - 1].x * 0.7, H + 0.2, e1.z + nrms[nrms.length - 1].z * 0.7)];
    }
  }

  // ---------- Rock waterfall ----------
  if (d.features.includes('rock')) {
    const pts = densify(outline, 0.8);
    let best = 0, score = -Infinity;
    pts.forEach((p, i) => {
      const s = -p.x * 0.55 + p.z * 1.0;
      if (s > score) { score = s; best = i; }
    });
    const a = pts[(best - 1 + pts.length) % pts.length], c = pts[(best + 1) % pts.length], p = pts[best];
    const nrm = new THREE.Vector3(c.z - a.z, 0, -(c.x - a.x)).normalize();
    const tan = new THREE.Vector3(c.x - a.x, 0, c.z - a.z).normalize();
    const rockMat = mat(new THREE.MeshStandardMaterial({ color: '#8c8377', roughness: 0.95, flatShading: true }));
    const base = new THREE.Vector3(p.x, 0, p.z);
    const placements = [
      [2.0, 0.0, 0.6, 2.2], [3.6, -2.2, 0.4, 1.9], [3.4, 2.4, 0.5, 1.8], [4.6, 0.3, 1.6, 2.3], [2.4, -1.8, 1.6, 1.3], [2.5, 1.9, 1.7, 1.3], [3.2, 0.2, 3.0, 1.5], [5.4, -1.4, 0.8, 1.7], [5.6, 2.0, 0.6, 1.6],
    ];
    for (const [out, side, y, s] of placements) {
      const geo = new THREE.IcosahedronGeometry(s, 1);
      const pp = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pp.count; i++) {
        const k = 0.75 + rand() * 0.5;
        pp.setXYZ(i, pp.getX(i) * k, pp.getY(i) * k * 0.7, pp.getZ(i) * k);
      }
      geo.computeVertexNormals();
      const r = new THREE.Mesh(geo, rockMat);
      r.position.copy(base).add(nrm.clone().multiplyScalar(out)).add(tan.clone().multiplyScalar(side));
      r.position.y = y;
      r.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      add(r);
    }
    const origin = base.clone().add(nrm.clone().multiplyScalar(1.1));
    origin.y = 2.9;
    const inward = nrm.clone().negate();
    const sh = new THREE.Mesh(sheetGeometry(origin, tan, inward, 2.2, WATER_Y, 1.4), mat(sheetMaterial(shared, new THREE.Color(fin.water))));
    sh.renderOrder = 3;
    add(sh, 'none');
    const land = origin.clone().add(inward.clone().multiplyScalar(1.4));
    addFoam(land.x, land.z, 3.2);
    bubblers.push(new THREE.Vector3(land.x, land.z, 1));
  }

  // ---------- Fire bowls ----------
  if (d.features.includes('fire')) {
    let spots = wallEnds;
    const onDeck = spots.length < 2;
    if (onDeck) {
      const pts = densify(outline, 0.8);
      const pick = (f: (p: Pt) => number) => pts.reduce((bst, p) => (f(p) > f(bst) ? p : bst), pts[0]);
      const l = pick((p) => p.z - p.x * 0.7), r = pick((p) => p.z + p.x * 0.7 - (p.x > spaCx - 6 ? 100 : 0));
      spots = [l, r].map((p) => new THREE.Vector3(p.x, 0, p.z + 3.2));
    }
    const bowlMat = mat(new THREE.MeshStandardMaterial({ color: '#6f6a64', roughness: 0.85 }));
    const flameMat = mat(flameMaterial(shared));
    const prof = [new THREE.Vector2(0, 0), new THREE.Vector2(0.55, 0), new THREE.Vector2(0.75, 0.15), new THREE.Vector2(1.35, 0.9), new THREE.Vector2(1.45, 1.05), new THREE.Vector2(1.25, 1.05), new THREE.Vector2(1.15, 0.85), new THREE.Vector2(0, 0.85)];
    for (const s of spots.slice(0, FEATURE_QTY.fire)) {
      const fg = new THREE.Group();
      const ped = onDeck ? 1.6 : 0;
      if (onDeck) {
        const pd = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, ped, 24), bowlMat);
        pd.position.y = ped / 2;
        pd.castShadow = pd.receiveShadow = true;
        fg.add(pd);
      }
      const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), bowlMat);
      bowl.position.y = ped;
      bowl.castShadow = bowl.receiveShadow = true;
      fg.add(bowl);
      for (let k = 0; k < 3; k++) {
        const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.2), flameMat);
        fl.position.y = ped + 0.85 + 1.1;
        fl.rotation.y = (k / 3) * Math.PI;
        fl.renderOrder = 4;
        fg.add(fl);
      }
      const pl = new THREE.PointLight('#ff9a4a', 0, 26, 1.8);
      pl.position.y = ped + 2;
      fg.add(pl);
      fires.push({ light: pl });
      fg.position.copy(s);
      group.add(fg);
    }
  }

  // ---------- Deck jets ----------
  if (d.features.includes('jets')) {
    const pts = densify(outline, 0.6).map((p, i, arr) => {
      const a = arr[(i - 1 + arr.length) % arr.length], c = arr[(i + 1) % arr.length];
      const nrm = { x: c.z - a.z, z: -(c.x - a.x) };
      const l = Math.hypot(nrm.x, nrm.z) || 1;
      return { p, n: { x: nrm.x / l, z: nrm.z / l } };
    });
    const front = pts.filter((q) => q.n.z < -0.75 && q.p.x > b.minX + (b.maxX - b.minX) * 0.3 && q.p.x < Math.min(b.maxX - 3, spaCx - 6));
    const qty = FEATURE_QTY.jets;
    if (front.length >= qty) {
      const per = 70;
      const from: number[] = [], to: number[] = [], phase: number[] = [], jit: number[] = [], pos: number[] = [];
      for (let k = 0; k < qty; k++) {
        const q = front[Math.round(((k + 0.5) / qty) * (front.length - 1))];
        const o = new THREE.Vector3(q.p.x + q.n.x * 1.3, 0.1, q.p.z + q.n.z * 1.3);
        const tz = spanAtX(outline, q.p.x);
        const t = new THREE.Vector3(q.p.x + (k - (qty - 1) / 2) * 0.6, WATER_Y, q.p.z + Math.min(6.5, (tz[1] - tz[0]) * 0.45));
        bubblers.push(new THREE.Vector3(t.x, t.z, 1));
        for (let i = 0; i < per; i++) {
          from.push(o.x, o.y, o.z); to.push(t.x, t.y, t.z); phase.push(i / per); jit.push(rand() * 2 - 1); pos.push(0, 0, 0);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('aFrom', new THREE.Float32BufferAttribute(from, 3));
      geo.setAttribute('aTo', new THREE.Float32BufferAttribute(to, 3));
      geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
      geo.setAttribute('aJit', new THREE.Float32BufferAttribute(jit, 1));
      const pts2 = new THREE.Points(geo, mat(jetMaterial(shared)));
      pts2.frustumCulled = false;
      pts2.renderOrder = 4;
      group.add(pts2);
    }
  }

  // bubbler slots
  for (let i = 0; i < MAX_BUBBLERS; i++) {
    const v = waterU.uBubblers.value[i];
    const s = bubblers[i];
    if (s) v.copy(s);
    else v.set(0, 0, 0);
  }

  // ---------- Furniture ----------
  const furn = buildFurniture(b.minZ, b.minX, ledgeInfo, shared);
  furn.traverse((o) => { if (o instanceof THREE.Mesh) clipMats.push(o.material as THREE.Material); });
  group.add(furn);
  frontOnly.push(...furn.children.filter((c) => c.position.z < 0 && !(ledgeInfo && c.position.y < 0)));

  // ---------- Cutaway section (shown in the "under the water" view) ----------
  const cutaway = new THREE.Group();
  {
    const top = 0.0;
    const sect = sectionProfile(xl, xr, profile, top);
    const maxD = Math.max(...profile.map((p) => p.d));
    const soilShape = new THREE.Shape([
      new THREE.Vector2(YARD.deckMinX, top), new THREE.Vector2(YARD.deckMinX, -maxD - 4), new THREE.Vector2(YARD.deckMaxX, -maxD - 4), new THREE.Vector2(YARD.deckMaxX, top),
    ]);
    soilShape.holes.push(new THREE.Path(sect.slice().reverse()));
    const soilTex = soilTexture().clone();
    soilTex.needsUpdate = true;
    soilTex.repeat.set(1 / 4, 1 / 4);
    const soil = new THREE.Mesh(new THREE.ShapeGeometry(soilShape), new THREE.MeshStandardMaterial({ map: soilTex, roughness: 1 }));
    // uv in feet
    const su = soil.geometry.attributes.uv as THREE.BufferAttribute;
    const sp = soil.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < su.count; i++) su.setXY(i, sp.getX(i), sp.getY(i));
    (soil.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    soil.position.z = 0.02;
    cutaway.add(soil);
    // deck slab edge
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(YARD.deckMaxX - YARD.deckMinX, 0.5), new THREE.MeshStandardMaterial({ color: deck.base, roughness: 0.9, side: THREE.DoubleSide }));
    slab.position.set(0, -0.25, 0.015);
    cutaway.add(slab);
    // water body in section
    const wsect = sect.map((v) => new THREE.Vector2(v.x, Math.min(v.y, WATER_Y)));
    const wShape = new THREE.Shape(wsect);
    const wMesh = new THREE.Mesh(new THREE.ShapeGeometry(wShape), new THREE.MeshBasicMaterial({ color: new THREE.Color(fin.water), transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
    wMesh.position.z = -0.01;
    cutaway.add(wMesh);
    // shell line
    const lineGeo = new THREE.BufferGeometry().setFromPoints(sect.map((v) => new THREE.Vector3(v.x, v.y, -0.03)));
    cutaway.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#ffffff' })));
    const wl = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(xl, WATER_Y, -0.03), new THREE.Vector3(xr, WATER_Y, -0.03)]);
    cutaway.add(new THREE.Line(wl, new THREE.LineBasicMaterial({ color: '#bff3ff' })));
    cutaway.visible = false;
    const s = g.shape;
    if (!s.flat) labels.push({ text: `Shallow end · ${s.shallow} ft`, pos: new THREE.Vector3(xl + (xr - xl) * 0.4, -s.shallow, 0) });
    labels.push({ text: `${s.flat ? 'Depth' : 'Deep end'} · ${s.deep} ft`, pos: new THREE.Vector3(xl + (xr - xl) * 0.88, -s.deep, 0) });
    labels.push({ text: 'Entry steps', pos: new THREE.Vector3(profile[ledgeInfo ? 2 : 1].x + 0.5, -depthAt(profile, profile[ledgeInfo ? 2 : 1].x + 0.5), 0) });
  }
  group.add(cutaway);

  const center = new THREE.Vector3((b.minX + b.maxX) / 2 + (d.spa !== 'none' ? 2 : 0), -1, (b.minZ + b.maxZ) / 2);
  const size = Math.max(b.maxX - b.minX + (d.spa !== 'none' ? 7 : 0), (b.maxZ - b.minZ) * 1.6);

  return {
    group, waterMeshes, frontOnly, clipMats, cutaway, labels, fires,
    lightColor: new THREE.Color(light.color), lightCycle: !!light.cycle, center, size,
    dispose: () => {
      group.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line) {
          o.geometry.dispose();
          const m = o.material as THREE.Material | THREE.Material[];
          (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
        }
      });
      lightGlowMat.dispose();
    },
    // sprites are tinted every frame by the scene
    ...{ glowSprites, lightGlowMat },
  } as BuiltPool & { glowSprites: THREE.Sprite[]; lightGlowMat: THREE.SpriteMaterial };
}
