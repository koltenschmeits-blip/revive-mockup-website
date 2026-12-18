import * as THREE from 'three';
import { SKY_GLSL } from './sky';

export const MAX_RIPPLES = 6;
export const MAX_BUBBLERS = 12;

export function waterUniforms(sky: Record<string, THREE.IUniform>) {
  return {
    ...sky,
    uWind: { value: 0.5 },
    uWindDir: { value: new THREE.Vector2(0.8, 0.6).normalize() },
    uWaterColor: { value: new THREE.Color('#22b5c8') },
    uAmbient: { value: 1 },
    uPoolLight: { value: 0 },
    uPoolLightColor: { value: new THREE.Color('#ffd9a0') },
    uScene: { value: null as THREE.Texture | null },
    uDepth: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uNear: { value: 0.1 },
    uFar: { value: 1000 },
    uRipples: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -100, 0)) },
    uBubblers: { value: Array.from({ length: MAX_BUBBLERS }, () => new THREE.Vector3(0, 0, 0)) },
    uExtraDepth: { value: 0 },
    uMotion: { value: 1 },
  };
}

export type WaterUniforms = ReturnType<typeof waterUniforms>;

export function makeWaterMaterial(u: WaterUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: u as unknown as Record<string, THREE.IUniform>,
    transparent: false,
    clipping: true,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec4 vClip;
      #include <clipping_planes_pars_vertex>
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        vClip = projectionMatrix * mvPosition;
        gl_Position = vClip;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <packing>
      #include <clipping_planes_pars_fragment>
      ${SKY_GLSL}
      uniform float uWind;
      uniform vec2 uWindDir;
      uniform vec3 uWaterColor;
      uniform float uAmbient;
      uniform float uPoolLight;
      uniform vec3 uPoolLightColor;
      uniform sampler2D uScene;
      uniform sampler2D uDepth;
      uniform vec2 uResolution;
      uniform float uNear;
      uniform float uFar;
      uniform vec4 uRipples[${MAX_RIPPLES}];
      uniform vec3 uBubblers[${MAX_BUBBLERS}];
      uniform float uExtraDepth;
      uniform float uMotion;
      varying vec3 vWorld;
      varying vec4 vClip;

      float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      // value noise with analytic derivative
      vec3 noised(vec2 p){
        vec2 i = floor(p), f = fract(p);
        vec2 u = f*f*(3.0-2.0*f), du = 6.0*f*(1.0-f);
        float a = hash(i), b = hash(i+vec2(1,0)), c = hash(i+vec2(0,1)), d = hash(i+vec2(1,1));
        return vec3(a + (b-a)*u.x + (c-a)*u.y + (a-b-c+d)*u.x*u.y,
                    du * (vec2(b-a, c-a) + (a-b-c+d)*u.yx));
      }

      // Surface slope (dh/dx, dh/dz) from wind-driven ripples, tap ripples and bubblers.
      vec2 slope(vec2 p, float t){
        vec2 g = vec2(0.0);
        vec2 wd = uWindDir;
        vec2 wp = vec2(-wd.y, wd.x);
        float amp = 0.012 + 0.05 * uWind;
        // directional swells
        for (int i = 0; i < 4; i++){
          float fi = float(i);
          vec2 dir = normalize(wd + wp * (fi - 1.5) * 0.45);
          float k = 1.6 + fi * 1.35;
          float ph = dot(dir, p) * k - t * sqrt(9.8 * k) * 0.35 + fi * 1.7;
          g += dir * cos(ph) * k * amp / (1.0 + fi);
        }
        // wind-blown cat's-paw ripples (noise scrolling with the wind)
        vec2 q = p * 2.2 - wd * t * (0.6 + uWind);
        vec3 n1 = noised(q);
        vec3 n2 = noised(q * 2.3 + 7.1 - wd * t * 0.9);
        float gust = 0.55 + 0.45 * noised(p * 0.15 - wd * t * 0.2).x;
        g += (n1.yz * 2.2 + n2.yz * 2.3 * 0.55) * amp * 0.55 * gust;
        // tap ripples
        for (int i = 0; i < ${MAX_RIPPLES}; i++){
          vec4 r = uRipples[i];
          float age = t - r.z;
          if (age < 0.0 || age > 6.0) continue;
          vec2 d = p - r.xy;
          float dist = length(d) + 1e-4;
          float front = age * 2.2;
          float env = exp(-pow((dist - front) * 0.9, 2.0)) * exp(-age * 0.7) * r.w;
          g += (d / dist) * cos(dist * 6.0 - age * 13.0) * env * 0.35;
        }
        // bubblers: local boil
        for (int i = 0; i < ${MAX_BUBBLERS}; i++){
          vec3 b = uBubblers[i];
          if (b.z < 0.5) continue;
          vec2 d = p - b.xy;
          float f = exp(-dot(d, d) * 1.6);
          vec3 bn = noised(p * 7.0 + vec2(t * 3.0, -t * 2.3));
          g += (bn.yz + (d / (length(d) + 0.05)) * sin(length(d) * 9.0 - t * 10.0) * 0.6) * f * 0.35;
        }
        return g;
      }

      float linDepth(float z){ return perspectiveDepthToViewZ(z, uNear, uFar); }

      void main(){
        #include <clipping_planes_fragment>
        float t = uTime * uMotion;
        vec2 g = slope(vWorld.xz, t);
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 V = normalize(cameraPosition - vWorld);
        float NoV = max(dot(N, V), 0.0);
        float fres = 0.02 + 0.98 * pow(1.0 - NoV, 5.0);

        // reflection: the same sky as the dome, plus the sun's glint
        vec3 R = reflect(-V, N);
        R.y = abs(R.y);
        vec3 refl = skyColor(R, false);
        float sd = max(dot(R, uSunDir), 0.0);
        float sunUp = smoothstep(-0.05, 0.08, uSunDir.y);
        refl += uSunColor * (pow(sd, 900.0) * 40.0 + pow(sd, 90.0) * 1.2) * sunUp;
        // night: reflect the pool lights a touch
        refl += uPoolLightColor * uPoolLight * 0.08;

        // refraction: the pool interior rendered beforehand, offset by the ripple slope
        vec2 suv = (vClip.xy / vClip.w) * 0.5 + 0.5;
        float myZ = -( (viewMatrix * vec4(vWorld, 1.0)).z );
        vec2 off = g * 0.12 / max(myZ * 0.08, 1.0) * 3.0;
        vec2 ruv = clamp(suv + off, 0.001, 0.999);
        float sceneZ = -linDepth(texture2D(uDepth, ruv).x);
        if (sceneZ < myZ) { ruv = suv; sceneZ = -linDepth(texture2D(uDepth, suv).x); }
        vec3 under = texture2D(uScene, ruv).rgb;
        float thick = max(sceneZ - myZ, 0.0) * mix(0.55, 1.0, NoV) + uExtraDepth;

        // absorption tuned from the water color: clear in the shallows, rich in the deep end
        vec3 absorb = (vec3(1.0) - uWaterColor) * 0.42 + 0.04;
        vec3 trans = exp(-absorb * thick);
        vec3 lightIn = uSkyTop * 0.25 + uSunColor * max(uSunDir.y, 0.0) * 0.9 + uSkyHorizon * 0.15;
        vec3 scatter = uWaterColor * (lightIn * uAmbient * 0.55 + uPoolLightColor * uPoolLight * 1.1);
        vec3 body = under * trans + scatter * (1.0 - trans);

        vec3 col = mix(body, refl, fres);
        // soft edge sparkle where the slope is steep
        col += uSunColor * smoothstep(0.08, 0.2, length(g)) * 0.05 * sunUp;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Adds caustics and the underwater light glow to a standard material (pool floor and walls). */
export function patchUnderwater(mat: THREE.MeshStandardMaterial, shared: { uTime: THREE.IUniform; uCaustic: THREE.IUniform; uPoolLight: THREE.IUniform; uPoolLightColor: THREE.IUniform; uMotion: THREE.IUniform }, waterY: number) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldU;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldU = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldU;
        uniform float uTime; uniform float uCaustic; uniform float uPoolLight; uniform vec3 uPoolLightColor; uniform float uMotion;
        float causticF(vec2 p, float t){
          vec2 i = p; float c = 1.0; float inten = 0.005;
          for (int n = 0; n < 4; n++){
            float tt = t * (1.0 - (3.5 / float(n + 1)));
            i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
            c += 1.0 / max(length(vec2(p.x * inten / (sign(sin(i.x + tt)) * max(abs(sin(i.x + tt)), 1e-3)), p.y * inten / (sign(cos(i.y + tt)) * max(abs(cos(i.y + tt)), 1e-3)))), 1e-3);
          }
          c /= 4.0; c = 1.17 - pow(max(c, 0.0), 1.4);
          return clamp(pow(abs(c), 8.0), 0.0, 1.6);
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          float under = smoothstep(${(waterY + 0.05).toFixed(2)}, ${(waterY - 0.25).toFixed(2)}, vWorldU.y);
          float ca = causticF(vWorldU.xz * 0.75, uTime * 0.55 * uMotion + 23.0);
          outgoingLight += diffuseColor.rgb * ca * uCaustic * under * 0.55;
          float glow = under * (0.55 + 0.45 * smoothstep(0.0, -5.0, vWorldU.y));
          outgoingLight += diffuseColor.rgb * uPoolLightColor * uPoolLight * glow * 0.9;
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'underwater' + waterY.toFixed(2);
}

/** Gentle wind sway for plants (vertex displacement grows with height). */
export function patchWind(mat: THREE.Material, shared: { uTime: THREE.IUniform; uWind: THREE.IUniform; uMotion: THREE.IUniform }, amount = 1, heightRef = 6) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind; uniform float uMotion;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          #ifdef USE_INSTANCING
            wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          #endif
          float hgt = clamp(wp.y / ${heightRef.toFixed(1)}, 0.0, 1.5);
          float t = uTime * uMotion;
          float gust = 0.6 + 0.4 * sin(t * 0.35 + wp.x * 0.05) * sin(t * 0.21 + wp.z * 0.07);
          float s = (sin(t * 1.7 + wp.x * 0.35 + wp.z * 0.2) + 0.5 * sin(t * 3.1 + wp.z * 0.9)) * ${(0.06 * amount).toFixed(3)} * (0.4 + uWind) * gust;
          transformed.x += s * hgt * hgt;
          transformed.z += s * 0.6 * hgt * hgt;
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'wind' + amount + heightRef;
}
