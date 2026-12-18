// Real-time pool scene: renderer, camera, lighting, time of day, and the per-frame loop.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Design, TimeOfDay } from '../design';
import { WATER_Y } from '../shapes';
import { finishes } from '../config';
import { buildBackyard, type Backyard } from './backyard';
import { buildPool, type BuiltPool } from './pool';
import { PRESETS, lerpPreset, makeSky, skyUniforms, sunDirection, type TimePreset } from './sky';
import { MAX_RIPPLES, waterUniforms } from './water';

export type SceneOpts = { quality: 'high' | 'low'; reducedMotion: boolean };
export type Label = { text: string; x: number; y: number };

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class PoolScene {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private skyU = skyUniforms();
  private waterU = waterUniforms(this.skyU as unknown as Record<string, THREE.IUniform>);
  private shared = {
    uTime: this.skyU.uTime,
    uWind: { value: 0.5 },
    uMotion: { value: 1 },
    uNight: this.skyU.uNight,
    uCaustic: { value: 1 },
    uPoolLight: { value: 0 },
    uPoolLightColor: { value: new THREE.Color('#ffd9a0') },
  };
  private yard: Backyard;
  private pool: (BuiltPool & { glowSprites: THREE.Sprite[]; lightGlowMat: THREE.SpriteMaterial }) | null = null;
  private rt: THREE.WebGLRenderTarget;
  private rtScale: number;
  private pmrem: THREE.PMREMGenerator;
  private envScene = new THREE.Scene();
  private envRT: THREE.WebGLRenderTarget | null = null;
  private clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private cutaway = false;
  private preset: TimePreset = PRESETS.afternoon;
  private trans: { from: TimePreset; to: TimePreset; t: number } | null = null;
  private time = 0;
  private running = false;
  private raf = 0;
  private last = 0;
  private rippleIdx = 0;
  private viewOffset = { x: 0, y: 0 };
  private camTween: { fromP: THREE.Vector3; toP: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3; t: number; dur: number } | null = null;
  private savedCam: { p: THREE.Vector3; t: THREE.Vector3 } | null = null;
  private down: { x: number; y: number; t: number } | null = null;
  private envDirty = true;
  onFrame: ((labels: Label[] | null) => void) | null = null;
  interactive = false;

  constructor(private canvas: HTMLCanvasElement, private opts: SceneOpts) {
    const high = opts.quality === 'high';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: high, powerPreference: 'high-performance', alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, high ? 2 : 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.localClippingEnabled = true;
    this.shared.uMotion.value = opts.reducedMotion ? 0.0 : 1;
    this.waterU.uMotion = this.shared.uMotion;

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 1500);
    this.camera.position.set(-20, 18, -48);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = THREE.MathUtils.degToRad(84);
    this.controls.minPolarAngle = THREE.MathUtils.degToRad(12);
    this.controls.minDistance = 14;
    this.controls.maxDistance = 200;
    this.controls.enablePan = false;
    this.controls.enabled = false;
    this.controls.rotateSpeed = 0.6;

    this.scene.fog = new THREE.Fog('#cfe2f2', 160, 620);
    this.scene.add(makeSky(this.skyU));
    this.envScene.add(makeSky(this.skyU));

    this.sun = new THREE.DirectionalLight('#ffffff', 3);
    this.sun.castShadow = true;
    const sm = high ? 2048 : 1024;
    this.sun.shadow.mapSize.set(sm, sm);
    const sc = this.sun.shadow.camera;
    sc.left = -70; sc.right = 70; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 400;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight('#bcd3ea', '#8a7a62', 1);
    this.scene.add(this.hemi);

    this.yard = buildBackyard(this.shared, opts.quality);
    this.scene.add(this.yard.group);

    this.rtScale = high ? 0.6 : 0.5;
    this.rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(2, 2) });
    this.waterU.uScene.value = this.rt.texture;
    this.waterU.uDepth.value = this.rt.depthTexture;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);

    this.applyPreset(this.preset);
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    canvas.addEventListener('pointerdown', (e) => (this.down = { x: e.clientX, y: e.clientY, t: performance.now() }));
    canvas.addEventListener('pointerup', (e) => this.onTap(e));
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.wantRun && this.start()));
  }

  private wantRun = false;

  // ---------- public API ----------

  setDesign(d: Design) {
    if (this.pool) {
      this.scene.remove(this.pool.group);
      this.pool.dispose();
    }
    this.pool = buildPool(d, this.shared, this.waterU) as typeof this.pool;
    this.scene.add(this.pool!.group);
    const fin = finishes.find((f) => f.id === d.finish)!;
    this.waterU.uWaterColor.value.set(fin.water);
    this.shared.uPoolLightColor.value.copy(this.pool!.lightColor);
    this.applyClipping();
    this.applyPreset(this.preset);
    this.renderer.shadowMap.needsUpdate = true;
    if (!this.running) this.renderOnce();
  }

  /** Smoothly moves to a time of day. */
  setTime(t: TimeOfDay, instant = false) {
    if (instant || this.opts.reducedMotion) {
      this.trans = null;
      this.applyPreset(PRESETS[t]);
      this.envDirty = true;
    } else this.trans = { from: this.preset, to: PRESETS[t], t: 0 };
    if (!this.running) this.renderOnce();
  }

  /** Continuous blend for scroll scenes: 0 = morning, 1 = afternoon, 2 = evening. */
  setTimeBlend(v: number) {
    this.trans = null;
    const p = v <= 1 ? lerpPreset(PRESETS.morning, PRESETS.afternoon, v) : lerpPreset(PRESETS.afternoon, PRESETS.evening, v - 1);
    this.applyPreset(p);
  }

  setCutaway(on: boolean) {
    if (on === this.cutaway || !this.pool) return;
    this.cutaway = on;
    this.applyClipping();
    const c = this.pool.center;
    if (on) {
      this.savedCam = { p: this.camera.position.clone(), t: this.controls.target.clone() };
      const dist = Math.max(30, this.pool.size * 1.05) / Math.min(1, this.camera.aspect * 0.9);
      this.tweenCamera(new THREE.Vector3(c.x - dist * 0.12, -1.4, -dist), new THREE.Vector3(c.x, -2.6, 0), 1.3);
      this.controls.maxPolarAngle = THREE.MathUtils.degToRad(100);
    } else {
      this.controls.maxPolarAngle = THREE.MathUtils.degToRad(84);
      const s = this.savedCam ?? this.defaultView();
      this.tweenCamera(s.p, s.t, 1.2);
    }
    if (!this.running) this.renderOnce();
  }

  /** The framing used by the configurator. */
  defaultView() {
    const c = this.pool?.center ?? new THREE.Vector3();
    const size = this.pool?.size ?? 40;
    // frame for the part of the canvas the panel leaves visible
    const w = this.canvas.clientWidth || 1;
    const a = Math.max(this.camera.aspect * (1 - (2 * this.frameInsetX) / w), 0.4);
    const aspectK = a < 0.8 ? 1.55 / a : Math.max(1, 1.25 / a);
    const r = (size * 0.95 + 16) * aspectK;
    const az = THREE.MathUtils.degToRad(-112), pol = THREE.MathUtils.degToRad(60);
    const p = new THREE.Vector3(c.x + r * Math.sin(pol) * Math.cos(az), r * Math.cos(pol), c.z + r * Math.sin(pol) * Math.sin(az));
    return { p, t: new THREE.Vector3(c.x, -0.5, c.z + 1) };
  }

  frameDefault(dur = 1.2) {
    const v = this.defaultView();
    if (dur <= 0) {
      this.camera.position.copy(v.p);
      this.controls.target.copy(v.t);
      this.camera.lookAt(v.t);
    } else this.tweenCamera(v.p, v.t, dur);
  }

  /** Hero camera path, driven by scroll progress 0..1. */
  setHeroProgress(p: number) {
    const c = this.pool?.center ?? new THREE.Vector3();
    const e = ease(Math.min(1, Math.max(0, p)));
    const nk = this.camera.aspect < 0.8 ? 1.45 : 1;
    const start = new THREE.Vector3(c.x + 6, 5.5 * nk, c.z - 31 * nk);
    const end = this.defaultView().p;
    const pos = start.clone().lerp(end, e);
    pos.y += Math.sin(e * Math.PI) * 3;
    this.camera.position.copy(pos);
    const t0 = new THREE.Vector3(c.x - 2, 2.2, c.z + 16), t1 = this.defaultView().t;
    const tgt = t0.lerp(t1, e);
    this.controls.target.copy(tgt);
    this.camera.lookAt(tgt);
    if (!this.running) this.renderOnce();
  }

  frameInsetX = 0;
  setFrameInset(x: number) {
    this.frameInsetX = x;
  }

  setViewOffset(x: number, y: number) {
    this.viewOffset = { x, y };
    this.resize();
  }

  setInteractive(on: boolean) {
    this.interactive = on;
    this.controls.enabled = on;
  }

  start() {
    this.wantRun = true;
    if (this.running || document.hidden) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.tick(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(keepWant = true) {
    if (!keepWant) this.wantRun = false;
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  pause() {
    this.stop(false);
  }

  ripple(x: number, z: number, amp = 1) {
    const r = this.waterU.uRipples.value[this.rippleIdx++ % MAX_RIPPLES];
    r.set(x, z, this.time, amp);
  }

  snapshot(): string {
    this.renderOnce();
    return this.canvas.toDataURL('image/jpeg', 0.9);
  }

  // ---------- internals ----------

  private onTap(e: PointerEvent) {
    if (!this.down || !this.interactive) return;
    const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y);
    if (moved > 6 || performance.now() - this.down.t > 400) return;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hits = this.pool ? ray.intersectObjects(this.pool.waterMeshes, false) : [];
    if (hits[0]) this.ripple(hits[0].point.x, hits[0].point.z, 1.2);
  }

  private tweenCamera(p: THREE.Vector3, t: THREE.Vector3, dur: number) {
    if (this.opts.reducedMotion) dur = 0.01;
    this.camTween = { fromP: this.camera.position.clone(), toP: p.clone(), fromT: this.controls.target.clone(), toT: t.clone(), t: 0, dur };
  }

  private applyClipping() {
    const planes = this.cutaway ? [this.clipPlane] : [];
    for (const m of [...this.yard.clipMats, ...(this.pool?.clipMats ?? [])]) {
      m.clippingPlanes = planes;
      m.needsUpdate = true;
    }
    for (const o of [...this.yard.frontOnly, ...(this.pool?.frontOnly ?? [])]) o.visible = !this.cutaway;
    if (this.pool) this.pool.cutaway.visible = this.cutaway;
    this.renderer.shadowMap.needsUpdate = true;
  }

  private applyPreset(p: TimePreset) {
    this.preset = p;
    const dir = sunDirection(p);
    const lightDir = dir.y < 0.12 ? new THREE.Vector3(dir.x, 0.35, dir.z).normalize() : dir; // keep a soft moon/dusk key light above the horizon
    this.sun.position.copy(lightDir).multiplyScalar(160);
    this.sun.target.position.set(0, 0, 0);
    this.sun.color.copy(p.sunColor);
    this.sun.intensity = p.sunIntensity;
    this.hemi.color.copy(p.hemiSky);
    this.hemi.groundColor.copy(p.hemiGround);
    this.hemi.intensity = p.hemiIntensity;
    const u = this.skyU;
    u.uSkyTop.value.copy(p.skyTop);
    u.uSkyHorizon.value.copy(p.skyHorizon);
    u.uGlow.value.copy(p.glow);
    u.uSunDir.value.copy(dir);
    u.uSunColor.value.copy(p.sunColor).multiplyScalar(Math.max(0.2, p.sunIntensity / 3));
    u.uNight.value = p.night;
    u.uClouds.value = p.clouds;
    (this.scene.fog as THREE.Fog).color.copy(p.skyHorizon).multiplyScalar(0.92);
    this.renderer.toneMappingExposure = p.exposure;
    const night = p.night;
    this.shared.uPoolLight.value = night * 1.0;
    this.shared.uCaustic.value = Math.max(0, Math.min(1, dir.y * 3)) * 1.1;
    this.waterU.uAmbient.value = 0.35 + 0.65 * (1 - night);
    for (const nm of this.yard.nightMats) {
      nm.mat.emissive.copy(nm.color);
      nm.mat.emissiveIntensity = nm.max * night;
    }
    for (const nl of this.yard.nightLights) nl.light.intensity = nl.max * night;
    if (this.pool) {
      this.pool.lightGlowMat.opacity = Math.min(1, night * 1.1);
      for (const f of this.pool.fires) f.light.intensity = 30 + night * 160;
    }
    this.scene.environmentIntensity = 0.35 + 0.5 * (1 - night);
    this.renderer.shadowMap.needsUpdate = true;
  }

  private updateEnv() {
    const old = this.envRT;
    this.envRT = this.pmrem.fromScene(this.envScene, 0, 1, 1000);
    this.scene.environment = this.envRT.texture;
    old?.dispose();
    this.envDirty = false;
  }

  private resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    if (this.viewOffset.x || this.viewOffset.y) this.camera.setViewOffset(w, h, this.viewOffset.x, this.viewOffset.y, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    const pr = this.renderer.getPixelRatio();
    this.rt.setSize(Math.max(2, Math.round(w * pr * this.rtScale)), Math.max(2, Math.round(h * pr * this.rtScale)));
    this.waterU.uResolution.value.set(w, h);
    if (!this.running) this.renderOnce();
  }

  private tick(dt: number) {
    this.time += dt;
    this.skyU.uTime.value = this.time;
    // gusty wind
    const g = 0.5 + 0.3 * Math.sin(this.time * 0.13) * Math.sin(this.time * 0.37 + 1.3) + 0.15 * Math.sin(this.time * 0.9);
    this.shared.uWind.value = this.waterU.uWind.value = Math.max(0.15, g);
    if (this.trans) {
      this.trans.t = Math.min(1, this.trans.t + dt / 1.6);
      this.applyPreset(lerpPreset(this.trans.from, this.trans.to, ease(this.trans.t)));
      if (this.trans.t >= 1) {
        this.trans = null;
        this.envDirty = true;
      }
    }
    if (this.pool?.lightCycle) {
      const c = new THREE.Color().setHSL((this.time * 0.06) % 1, 0.85, 0.6);
      this.shared.uPoolLightColor.value.copy(c);
      this.pool.lightGlowMat.color.copy(c);
    } else if (this.pool) this.pool.lightGlowMat.color.copy(this.pool.lightColor);
    if (this.camTween) {
      const ct = this.camTween;
      ct.t = Math.min(1, ct.t + dt / ct.dur);
      const e = ease(ct.t);
      this.camera.position.lerpVectors(ct.fromP, ct.toP, e);
      this.controls.target.lerpVectors(ct.fromT, ct.toT, e);
      this.camera.lookAt(this.controls.target);
      if (ct.t >= 1) this.camTween = null;
    } else if (this.controls.enabled) this.controls.update();
    this.renderOnce();
  }

  private renderOnce() {
    if (!this.pool) return;
    if (this.envDirty) this.updateEnv();
    const r = this.renderer;
    // keep the camera above the water unless we're in the cutaway
    if (!this.cutaway && this.camera.position.y < WATER_Y + 1.5) this.camera.position.y = WATER_Y + 1.5;
    this.waterU.uNear.value = this.camera.near;
    this.waterU.uFar.value = this.camera.far;
    // pass 1: everything except water, for refraction and water depth
    for (const m of this.pool.waterMeshes) m.visible = false;
    r.setRenderTarget(this.rt);
    r.render(this.scene, this.camera);
    r.shadowMap.needsUpdate = false;
    for (const m of this.pool.waterMeshes) m.visible = true;
    r.setRenderTarget(null);
    r.render(this.scene, this.camera);
    if (this.onFrame) this.onFrame(this.cutaway ? this.labelPositions() : null);
  }

  private labelPositions(): Label[] {
    if (!this.pool) return [];
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    return this.pool.labels.map((l) => {
      const v = l.pos.clone().project(this.camera);
      return { text: l.text, x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
    });
  }
}
