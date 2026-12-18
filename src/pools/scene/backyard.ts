// The static backyard around the pool: lawn, grass, house, hedges, palms and distant trees.
import * as THREE from 'three';
import { grassTexture, hedgeTexture, stuccoTexture, frondTexture, rng, fabricTexture } from './textures';
import { patchWind } from './water';
import { flatShape } from './geometry';

export const YARD = { deckMinX: -46, deckMaxX: 46, deckMinZ: -22, houseZ: 30 };

export type Shared = {
  uTime: THREE.IUniform; uWind: THREE.IUniform; uMotion: THREE.IUniform; uNight: THREE.IUniform;
};

export type Backyard = {
  group: THREE.Group;
  frontOnly: THREE.Object3D[]; // hidden in cutaway view
  nightMats: { mat: THREE.MeshStandardMaterial; color: THREE.Color; max: number }[];
  nightLights: { light: THREE.PointLight; max: number }[];
  clipMats: THREE.Material[];
};

export function buildBackyard(shared: Shared, quality: 'high' | 'low'): Backyard {
  const group = new THREE.Group();
  const frontOnly: THREE.Object3D[] = [];
  const nightMats: Backyard['nightMats'] = [];
  const nightLights: Backyard['nightLights'] = [];
  const clipMats: THREE.Material[] = [];
  const rand = rng(2024);

  // ---------- Lawn ----------
  const grassTex = grassTexture().clone();
  grassTex.needsUpdate = true;
  grassTex.repeat.set(400 / 6, 400 / 6);
  const lawnMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95, color: '#c9d6b0' });
  clipMats.push(lawnMat);
  // the lawn has a hole where the deck (and pool) sit
  const big = [{ x: -200, z: -200 }, { x: 200, z: -200 }, { x: 200, z: 200 }, { x: -200, z: 200 }];
  const deckHole = [{ x: YARD.deckMinX, z: YARD.deckMinZ }, { x: YARD.deckMaxX, z: YARD.deckMinZ }, { x: YARD.deckMaxX, z: YARD.houseZ + 1 }, { x: YARD.deckMinX, z: YARD.houseZ + 1 }];
  const lawnGeo = flatShape(big, [deckHole], -0.05);
  const luv = lawnGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < luv.count; i++) luv.setXY(i, luv.getX(i) / 6, luv.getY(i) / 6);
  grassTex.repeat.set(1, 1);
  const lawn = new THREE.Mesh(lawnGeo, lawnMat);
  lawn.receiveShadow = true;
  group.add(lawn);

  // ---------- Grass blades (instanced, sway in the wind) ----------
  {
    const blade = new THREE.BufferGeometry();
    const w = 0.07, h = 0.55;
    blade.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, w * 0.4, h * 0.6, 0, -w, 0, 0, w * 0.4, h * 0.6, 0, 0, h, 0], 3));
    const dark = new THREE.Color('#2c4517'), mid = new THREE.Color('#4d6e27'), tip = new THREE.Color('#9ab35a');
    const cols: number[] = [];
    for (const c of [dark, dark, mid, dark, mid, tip]) cols.push(c.r, c.g, c.b);
    blade.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    blade.computeVertexNormals();
    const bladeMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    patchWind(bladeMat, shared, 1.6, 0.55);
    clipMats.push(bladeMat);
    const count = quality === 'high' ? 26000 : 9000;
    const mesh = new THREE.InstancedMesh(blade, bladeMat, count);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    let i = 0;
    while (i < count) {
      // front lawn and side strips
      const x = -75 + rand() * 150;
      const z = -60 + rand() * 92;
      const inDeck = x > YARD.deckMinX - 0.5 && x < YARD.deckMaxX + 0.5 && z > YARD.deckMinZ - 0.5;
      const inBed = Math.abs(x) > 60;
      if (inDeck || inBed || z > YARD.houseZ) continue;
      // denser near the camera
      if (z > -24 && rand() < 0.5) continue;
      p.set(x, -0.05, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI);
      const sc = 0.6 + rand() * 0.8;
      s.set(sc, sc * (0.7 + rand() * 0.7), sc);
      m.compose(p, q, s);
      mesh.setMatrixAt(i++, m);
    }
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // ---------- Side walls with hedges ----------
  const stucco = stuccoTexture();
  const wallMat = new THREE.MeshStandardMaterial({ map: stucco, roughness: 0.9, color: '#e6e0d6' });
  clipMats.push(wallMat);
  const hedgeTex = hedgeTexture();
  const hedgeMat = new THREE.MeshStandardMaterial({ map: hedgeTex, roughness: 1, color: '#d4e3c4' });
  patchWind(hedgeMat, shared, 0.25, 7);
  clipMats.push(hedgeMat);
  for (const sx of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 7, 92), wallMat);
    wall.position.set(sx * 64, 3.5, -14);
    wall.castShadow = wall.receiveShadow = true;
    group.add(wall);
    const hedgeGeo = new THREE.BoxGeometry(4, 6.5, 88, 2, 8, 30);
    jitter(hedgeGeo, 0.35, rand);
    const hedge = new THREE.Mesh(hedgeGeo, hedgeMat);
    hedge.position.set(sx * 61, 3.2, -14);
    hedge.castShadow = hedge.receiveShadow = true;
    group.add(hedge);
  }

  // ---------- House ----------
  const house = new THREE.Group();
  const hz = YARD.houseZ;
  const body = new THREE.Mesh(new THREE.BoxGeometry(76, 12.5, 30), wallMat);
  body.position.set(0, 6.25, hz + 15);
  body.castShadow = body.receiveShadow = true;
  house.add(body);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(34, 10, 24), wallMat);
  upper.position.set(-17, 17.5, hz + 18);
  upper.castShadow = upper.receiveShadow = true;
  house.add(upper);
  // roof slab / loggia overhang (dark fascia)
  const fasciaMat = new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.6 });
  clipMats.push(fasciaMat);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(80, 1.1, 38), fasciaMat);
  roof.position.set(0, 12.9, hz + 12);
  roof.castShadow = true;
  house.add(roof);
  const roof2 = new THREE.Mesh(new THREE.BoxGeometry(38, 0.9, 28), fasciaMat);
  roof2.position.set(-17, 22.9, hz + 17);
  roof2.castShadow = true;
  house.add(roof2);
  // loggia columns
  for (let x = -36; x <= 36; x += 12) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1, 12.4, 1), fasciaMat);
    col.position.set(x, 6.2, hz - 6.5);
    col.castShadow = true;
    house.add(col);
  }
  // glass wall: night glow from inside
  const glassMat = new THREE.MeshStandardMaterial({ color: '#56656e', roughness: 0.08, metalness: 0.6, emissive: new THREE.Color('#ffcf8a'), emissiveIntensity: 0 });
  nightMats.push({ mat: glassMat, color: new THREE.Color('#ffc983'), max: 0.45 });
  clipMats.push(glassMat);
  const frameMat = fasciaMat;
  for (let x = -33; x < 33; x += 6.6) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 10.4), glassMat);
    pane.position.set(x + 3.3, 5.3, hz - 0.01);
    pane.rotation.y = Math.PI;
    house.add(pane);
    const mull = new THREE.Mesh(new THREE.BoxGeometry(0.25, 10.6, 0.3), frameMat);
    mull.position.set(x, 5.3, hz - 0.1);
    house.add(mull);
  }
  const upperGlass = new THREE.Mesh(new THREE.PlaneGeometry(26, 6), glassMat);
  upperGlass.position.set(-17, 17.6, hz + 5.99);
  upperGlass.rotation.y = Math.PI;
  house.add(upperGlass);
  // warm light spilling onto the patio at night
  for (const x of [-18, 18]) {
    const l = new THREE.PointLight('#ffc27a', 0, 40, 1.6);
    l.position.set(x, 10, hz - 3);
    house.add(l);
    nightLights.push({ light: l, max: 140 });
  }
  // string lights along the loggia
  {
    const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: new THREE.Color('#ffd28a'), emissiveIntensity: 0, roughness: 0.3 });
    nightMats.push({ mat: bulbMat, color: new THREE.Color('#ffd28a'), max: 4 });
    const n = 60;
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 8, 6), bulbMat, n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const x = -36 + t * 72;
      const seg = (x + 36) / 12;
      const local = seg - Math.floor(seg);
      const y = 12 - Math.sin(local * Math.PI) * 1.2;
      m.makeTranslation(x, y, hz - 6.9);
      bulbs.setMatrixAt(i, m);
    }
    house.add(bulbs);
  }
  group.add(house);

  // ---------- Palms ----------
  const frondMat = new THREE.MeshStandardMaterial({ map: frondTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, color: '#b9cf9a' });
  patchWind(frondMat, shared, 2.2, 22);
  clipMats.push(frondMat);
  const frondDepth = new THREE.MeshDepthMaterial({ map: frondTexture(), alphaTest: 0.45, depthPacking: THREE.RGBADepthPacking });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#8b7a62', roughness: 0.95 });
  clipMats.push(trunkMat);
  const palm = (x: number, z: number, h: number, lean: number) => {
    const g = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.3, h * 0.4, 0), new THREE.Vector3(lean, h, 0)]);
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.55, 10), trunkMat);
    // rings + taper
    const pos = trunk.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = y / h;
      const c = curve.getPoint(Math.min(1, Math.max(0, t)));
      const k = (1.25 - t * 0.45) * (1 + 0.06 * Math.sin(y * 6));
      pos.setX(i, c.x + (pos.getX(i) - c.x) * k);
      pos.setZ(i, c.z + (pos.getZ(i) - c.z) * k);
    }
    trunk.geometry.computeVertexNormals();
    trunk.castShadow = true;
    g.add(trunk);
    const top = curve.getPoint(1);
    for (let i = 0; i < 16; i++) {
      const geo = new THREE.PlaneGeometry(2.6, 9, 1, 8);
      geo.translate(0, 4.5, 0);
      const p = geo.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        const t = p.getY(k) / 9;
        p.setZ(k, -t * t * 4.5);
        p.setX(k, p.getX(k) * (1 - t * 0.3));
      }
      geo.computeVertexNormals();
      const fr = new THREE.Mesh(geo, frondMat);
      fr.customDepthMaterial = frondDepth;
      fr.position.copy(top);
      fr.rotation.order = 'YXZ';
      fr.rotation.y = (i / 16) * Math.PI * 2 + rand() * 0.3;
      fr.rotation.x = -0.9 - rand() * 0.5 + (i % 2 ? 0.35 : 0);
      fr.castShadow = true;
      g.add(fr);
    }
    g.position.set(x, 0, z);
    group.add(g);
    return g;
  };
  palm(-49, 24, 24, 2.5);
  palm(-53, 18, 19, -1.5);
  palm(50, 22, 26, -2);
  frontOnly.push(palm(54, -26, 21, 1.8));

  // ---------- Planter beds with small shrubs in front ----------
  {
    const shrubMat = new THREE.MeshStandardMaterial({ map: hedgeTex, roughness: 1, color: '#c9dcb4' });
    patchWind(shrubMat, shared, 0.5, 3);
    clipMats.push(shrubMat);
    const geo = new THREE.IcosahedronGeometry(1.4, 2);
    jitter(geo, 0.25, rand);
    const n = 34;
    const mesh = new THREE.InstancedMesh(geo, shrubMat, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      p.set(side * (57 - rand() * 4), 0.6, -40 + rand() * 66);
      const sc = 0.8 + rand() * 0.9;
      s.set(sc, sc * 0.8, sc);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
    }
    mesh.castShadow = true;
    group.add(mesh);
  }

  // ---------- Distant tree line (closes the horizon) ----------
  {
    const treeMat = new THREE.MeshStandardMaterial({ color: '#33492b', roughness: 1 });
    patchWind(treeMat, shared, 0.4, 40);
    const geo = new THREE.IcosahedronGeometry(1, 2);
    jitter(geo, 0.12, rand);
    const n = 160;
    const mesh = new THREE.InstancedMesh(geo, treeMat, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = -0.25 * Math.PI + rand() * 1.5 * Math.PI; // mostly behind and to the sides
      const r = 120 + rand() * 90;
      const sc = 7 + rand() * 9;
      p.set(Math.cos(a) * r, sc * 0.9, Math.sin(a) * r + 20);
      s.set(sc, sc * (1.1 + rand() * 0.9), sc);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
    }
    group.add(mesh);
  }

  return { group, frontOnly, nightMats, nightLights, clipMats };
}

/** Furniture placed around the pool (rebuilt with the pool so it never lands in the water). */
export function buildFurniture(_minZ: number, minX: number, ledge: { x0: number; x1: number; zSpan: [number, number]; y: number } | null, shared: Shared) {
  const g = new THREE.Group();
  const cushion = new THREE.MeshStandardMaterial({ map: fabricTexture('#f1ede4'), roughness: 0.9 });
  const frame = new THREE.MeshStandardMaterial({ color: '#2a2724', roughness: 0.5, metalness: 0.3 });
  const lounger = () => {
    const l = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.35, 4.6), frame);
    base.position.y = 0.6;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.35, 3.4), cushion);
    pad.position.set(0, 0.95, -0.55);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.35, 1.9), cushion);
    back.position.set(0, 1.45, 1.55);
    back.rotation.x = -0.6;
    for (const m of [base, pad, back]) { m.castShadow = true; m.receiveShadow = true; l.add(m); }
    for (const [x, z] of [[-1, -2.1], [1, -2.1], [-1, 2.1], [1, 2.1]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.45, 0.15), frame);
      leg.position.set(x, 0.22, z);
      l.add(leg);
    }
    return l;
  };
  // loungers on the deck at the shallow end, facing the pool
  const x = Math.max(YARD.deckMinX + 4, minX - 5.5);
  for (let i = 0; i < 3; i++) {
    const l = lounger();
    l.position.set(x, 0, -4 + i * 3.4);
    l.rotation.y = Math.PI / 2;
    g.add(l);
  }
  // umbrella with a fluttering canopy
  const ux = Math.max(YARD.deckMinX + 3, x - 4.5), uz = 7;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 8.5), frame);
  pole.position.set(ux, 4.25, uz);
  pole.castShadow = true;
  g.add(pole);
  const canopyMat = new THREE.MeshStandardMaterial({ map: fabricTexture('#ece6da'), roughness: 0.9, side: THREE.DoubleSide });
  patchWind(canopyMat, shared, 0.8, 9);
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(5, 1.6, 8, 2, true), canopyMat);
  canopy.position.set(ux, 8.3, uz);
  canopy.castShadow = true;
  g.add(canopy);
  // in-pool ledge loungers
  if (ledge) {
    const span = ledge.zSpan[1] - ledge.zSpan[0];
    const n = span > 9 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const l = lounger();
      l.scale.setScalar(0.9);
      const zz = ledge.zSpan[0] + span * ((i + 1) / (n + 1));
      l.position.set((ledge.x0 + ledge.x1) / 2 - 0.2, ledge.y, zz);
      l.rotation.y = -Math.PI / 2;
      g.add(l);
    }
  }
  return g;
}

function jitter(geo: THREE.BufferGeometry, amt: number, rand: () => number) {
  const p = geo.attributes.position as THREE.BufferAttribute;
  // keep shared vertices together by hashing positions
  const seen = new Map<string, [number, number, number]>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, [(rand() - 0.5) * amt * 2, (rand() - 0.5) * amt * 2, (rand() - 0.5) * amt * 2]);
    const d = seen.get(key)!;
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals();
}
