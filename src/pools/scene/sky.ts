import * as THREE from 'three';
import type { TimeOfDay } from '../design';

export type TimePreset = {
  sunElev: number; // degrees
  sunAz: number; // degrees, 0 = +x, 90 = +z (behind the house)
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  glow: THREE.Color; // sunrise/sunset glow near the sun on the horizon
  exposure: number;
  night: number; // 0..1: pool lights, windows, string lights, stars
  clouds: number;
};

const C = (h: string) => new THREE.Color(h);

export const PRESETS: Record<TimeOfDay, TimePreset> = {
  morning: {
    sunElev: 17, sunAz: 155, sunColor: C('#ffd2a6'), sunIntensity: 2.6,
    hemiSky: C('#bcd3ea'), hemiGround: C('#8a7a62'), hemiIntensity: 0.9,
    skyTop: C('#7ea9d6'), skyHorizon: C('#f3d9c2'), glow: C('#ffb27a'),
    exposure: 1.0, night: 0, clouds: 0.55,
  },
  afternoon: {
    sunElev: 52, sunAz: 115, sunColor: C('#fff3e2'), sunIntensity: 3.4,
    hemiSky: C('#b7d4f2'), hemiGround: C('#7f7a63'), hemiIntensity: 1.05,
    skyTop: C('#3c78c4'), skyHorizon: C('#cfe2f2'), glow: C('#fff6e0'),
    exposure: 0.95, night: 0, clouds: 0.4,
  },
  evening: {
    sunElev: -5, sunAz: 70, sunColor: C('#9fb4ff'), sunIntensity: 0.35,
    hemiSky: C('#33406b'), hemiGround: C('#2a2420'), hemiIntensity: 0.55,
    skyTop: C('#101a36'), skyHorizon: C('#3b3a5c'), glow: C('#ff8a4c'),
    exposure: 1.15, night: 1, clouds: 0.25,
  },
};

export function lerpPreset(a: TimePreset, b: TimePreset, t: number): TimePreset {
  const n = (x: number, y: number) => x + (y - x) * t;
  const c = (x: THREE.Color, y: THREE.Color) => x.clone().lerp(y, t);
  let daz = b.sunAz - a.sunAz;
  if (daz > 180) daz -= 360;
  if (daz < -180) daz += 360;
  return {
    sunElev: n(a.sunElev, b.sunElev), sunAz: a.sunAz + daz * t, sunColor: c(a.sunColor, b.sunColor), sunIntensity: n(a.sunIntensity, b.sunIntensity),
    hemiSky: c(a.hemiSky, b.hemiSky), hemiGround: c(a.hemiGround, b.hemiGround), hemiIntensity: n(a.hemiIntensity, b.hemiIntensity),
    skyTop: c(a.skyTop, b.skyTop), skyHorizon: c(a.skyHorizon, b.skyHorizon), glow: c(a.glow, b.glow),
    exposure: n(a.exposure, b.exposure), night: n(a.night, b.night), clouds: n(a.clouds, b.clouds),
  };
}

export function sunDirection(p: TimePreset): THREE.Vector3 {
  const e = THREE.MathUtils.degToRad(p.sunElev), a = THREE.MathUtils.degToRad(p.sunAz);
  return new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)).normalize();
}

/** GLSL shared by the sky dome and the water reflection, so reflections always match the sky. */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uGlow;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uNight;
uniform float uClouds;
uniform float uTime;

float sk_hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sk_noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(sk_hash(i), sk_hash(i+vec2(1,0)), f.x), mix(sk_hash(i+vec2(0,1)), sk_hash(i+vec2(1,1)), f.x), f.y);
}
float sk_fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<5;i++){ v += a*sk_noise(p); p *= 2.03; a *= 0.5; } return v; }

vec3 skyColor(vec3 dir, bool withSun){
  float h = max(dir.y, 0.0);
  vec3 col = mix(uSkyHorizon, uSkyTop, pow(h, 0.45));
  // warm glow near the sun on the horizon (sunrise / sunset)
  vec3 sh = normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + 1e-5);
  vec3 dh = normalize(vec3(dir.x, 0.0, dir.z) + 1e-5);
  float az = max(dot(sh, dh), 0.0);
  float low = 1.0 - smoothstep(-0.25, 0.45, uSunDir.y);
  col += uGlow * pow(az, 3.0) * exp(-h * 5.0) * (0.25 + 0.9 * low);
  float sd = max(dot(dir, uSunDir), 0.0);
  col += uSunColor * pow(sd, 12.0) * 0.18 * (1.0 - uNight * 0.8);
  if (withSun) col += uSunColor * smoothstep(0.9993, 0.9997, sd) * 18.0 * (1.0 - uNight);
  // clouds on a plane above
  if (dir.y > 0.0) {
    vec2 cp = dir.xz / (dir.y + 0.12) * 1.6 + vec2(uTime * 0.008, uTime * 0.003);
    float c = smoothstep(0.52, 0.85, sk_fbm(cp));
    vec3 cc = mix(vec3(1.0), uGlow, 0.35 * low) * (0.65 + 0.5 * (1.0 - uNight)) + uSunColor * pow(sd, 4.0) * 0.3;
    cc = mix(cc, uSkyHorizon * 0.9, uNight * 0.7);
    col = mix(col, cc, c * uClouds * smoothstep(0.0, 0.15, dir.y));
  }
  // stars
  if (withSun && uNight > 0.01 && dir.y > 0.05) {
    vec2 sp = dir.xz / dir.y * 140.0;
    float s = step(0.9985, sk_hash(floor(sp)));
    col += vec3(s) * uNight * smoothstep(0.05, 0.4, dir.y) * 0.8;
  }
  // below the horizon: dark ground haze
  col = mix(col, uSkyHorizon * 0.55, smoothstep(0.0, -0.08, dir.y));
  return col;
}
`;

export function skyUniforms() {
  return {
    uSkyTop: { value: new THREE.Color() },
    uSkyHorizon: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color() },
    uNight: { value: 0 },
    uClouds: { value: 0.4 },
    uTime: { value: 0 },
  };
}

export function makeSky(uniforms: ReturnType<typeof skyUniforms>) {
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      varying vec3 vDir;
      void main(){
        gl_FragColor = vec4(skyColor(normalize(vDir), true), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}
