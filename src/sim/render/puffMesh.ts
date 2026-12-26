// Draws one puff pool (puffPool.ts) as camera-facing soft sprites: one instanced quad, one draw call, no shadow.
import * as THREE from 'three';
import { FRAG_FOG } from '../heightFog';
import { NEAR_FADE_M, type PuffPool } from './puffPool';

/**
 * The light on dust and smoke, in one place. C-119's lighting table replaces the body of this function: today it adds up the
 * scene's own sun, sky fill and horizon colour the way a matt wall gets them (a puff has no lit side, so the sun counts for
 * most of what a facing wall gets).
 */
export function puffLight(sun: THREE.DirectionalLight, fill: THREE.HemisphereLight, horizon: THREE.Color, out: THREE.Color): THREE.Color {
  const sunShare = (sun.intensity * 0.68) / Math.PI;
  const fillShare = fill.intensity / Math.PI;
  return out.setRGB(
    sun.color.r * sunShare + fill.color.r * fillShare + horizon.r * 0.3,
    sun.color.g * sunShare + fill.color.g * fillShare + horizon.g * 0.3,
    sun.color.b * sunShare + fill.color.b * fillShare + horizon.b * 0.3
  );
}

const VERTEX = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec4 place;
attribute vec4 tint;
attribute float spin;
attribute float near;
varying vec3 vHeightFogWorld;
varying vec2 vAt;
varying float vUp;
varying vec4 vTint;
void main() {
  vec4 mvPosition = viewMatrix * vec4(place.xyz, 1.0);
  float c = cos(spin);
  float s = sin(spin);
  vec2 corner = mat2(c, s, -s, c) * position.xy;
  mvPosition.xy += corner * place.w;
  vAt = position.xy * 2.0;
  vUp = corner.y;
  vTint = tint;
  vHeightFogWorld = place.xyz;
  vTint.a *= smoothstep(${NEAR_FADE_M[0].toFixed(1)} * near, ${NEAR_FADE_M[1].toFixed(1)} * near, -mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 light;
uniform sampler2D lumps;
varying vec3 vHeightFogWorld;
varying vec2 vAt;
varying float vUp; // -0.7 to 0.7: a puff is lit from above and shaded below
varying vec4 vTint;
void main() {
  float edge = max(0.0, 1.0 - dot(vAt, vAt));
  float a = vTint.a * edge * edge * texture2D(lumps, vAt * 0.5 + 0.5).r;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vTint.rgb * light * (1.0 + vUp * 0.8), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${FRAG_FOG}
}`;

/** A small grey lump map, so a puff is not a perfect ball. Values 0.45 to 1. */
function lumpTexture(): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = (x / n) * Math.PI * 2;
      const v = (y / n) * Math.PI * 2;
      const w =
        Math.sin(u * 2 + Math.cos(v * 1 + 0.7) * 1.6) * 0.5 +
        Math.sin(v * 3 - Math.cos(u * 2 + 1.9) * 1.3) * 0.32 +
        Math.sin(u * 5 + v * 4 + Math.sin(v * 2) * 1.5) * 0.18;
      data[y * n + x] = Math.round(255 * (0.725 + 0.275 * w));
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** One material and one texture for every pool: dust and smoke differ in their numbers only. */
export function createPuffMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'puffs',
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), light: { value: new THREE.Color(1, 1, 1) }, lumps: { value: lumpTexture() } },
    fog: true,
    transparent: true,
    depthWrite: false,
  });
}

export function createPuffMesh(pool: PuffPool, material: THREE.ShaderMaterial, kind: string) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const attrs = (['place', 'tint', 'spin', 'near'] as const).map((name) => {
    const a = new THREE.InstancedBufferAttribute(pool[name], name === 'place' || name === 'tint' ? 4 : 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = kind;
  mesh.userData.kind = kind;
  mesh.frustumCulled = false; // The puffs move; the pool is small.
  mesh.renderOrder = 4; // Over the wheel marks and foot shadows on the road.
  return {
    mesh,
    /** Send the pool to the graphics card; nothing alive, nothing drawn. */
    upload: () => {
      const n = pool.alive();
      mesh.visible = n > 0;
      geo.instanceCount = n;
      if (n > 0) for (const a of attrs) a.needsUpdate = true;
    },
    dispose: () => geo.dispose(),
  };
}
