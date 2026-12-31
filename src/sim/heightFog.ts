import * as THREE from 'three';
import { glslFloat, HEIGHT_FOG_WEATHER } from './render/lightingTable';

/**
 * Street-level density stays on scene.fog (FogExp2). Fragments below the
 * quay thicken toward the harbour; fragments up Wanbrow thin out.
 * y = 1 is the Harbour Street grade.
 */

const VERT_COMMON = /* glsl */ `#include <common>
varying vec3 vHeightFogWorld;`;

const VERT_WORLD = /* glsl */ `#include <project_vertex>
{
  vec4 hfWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    hfWorld = instanceMatrix * hfWorld;
  #endif
  #ifdef USE_BATCHING
    hfWorld = batchingMatrix * hfWorld;
  #endif
  vHeightFogWorld = (modelMatrix * hfWorld).xyz;
}`;

const FRAG_COMMON = /* glsl */ `#include <common>
varying vec3 vHeightFogWorld;`;

/** Needs `vHeightFogWorld` (world position); shaders of their own that stand among the buildings use it too (render/puffMesh.ts). */
export const FRAG_FOG = /* glsl */ `#ifdef USE_FOG
  float hfAbove = vHeightFogWorld.y - 1.0;
  float hfScale = hfAbove < 0.0
    ? mix(1.0, 1.75, clamp(-hfAbove / 2.2, 0.0, 1.0))
    : mix(1.0, 0.30, clamp(hfAbove / 10.0, 0.0, 1.0));
  // Keep clear/windy/cloudy days (fogDensity <= 0.007) strictly unchanged; in snow/fog
  // (e.g. fogDensity 0.015 for 85 m visibility), stop thinning elevated air and lift
  // effective density so distant objects like the wharf steamer vanish into haze.
  float hfThick = smoothstep(${glslFloat(HEIGHT_FOG_WEATHER.clearMaxDensity)}, ${glslFloat(HEIGHT_FOG_WEATHER.thickMaxDensity)}, fogDensity);
  hfScale = mix(hfScale, max(hfScale, 1.0), hfThick);
  float hfDensity = fogDensity * hfScale * mix(1.0, ${glslFloat(HEIGHT_FOG_WEATHER.liftMax)}, hfThick);
  float fogFactor = 1.0 - exp(-hfDensity * hfDensity * vFogDepth * vFogDepth);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;

type Compile = THREE.Material['onBeforeCompile'];

const addHeightFog: Compile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', VERT_COMMON).replace('#include <project_vertex>', VERT_WORLD);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', FRAG_COMMON).replace('#include <fog_fragment>', FRAG_FOG);
};

/**
 * The default for every standard and basic mesh material, whenever it is made: models that arrive after the start (train,
 * horses, driver, sheep) and their recoloured copies stand in the same mist as the street, and they all share one shader.
 */
const COVERED = [THREE.MeshStandardMaterial, THREE.MeshBasicMaterial];
for (const kind of COVERED) kind.prototype.onBeforeCompile = addHeightFog;

/** The same for the materials of `root` that rewrite their own shader (snow, rusticated stone, fenders) or are of another kind. */
export function installHeightFog(root: THREE.Object3D): void {
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of list) {
      if (seen.has(material)) continue;
      seen.add(material);
      if ((material as THREE.ShaderMaterial).isShaderMaterial) continue;
      if ('fog' in material && material.fog === false) continue;
      if (material.onBeforeCompile === addHeightFog) continue;

      const previous = material.onBeforeCompile;
      const previousKey = material.customProgramCacheKey.bind(material);
      material.onBeforeCompile = (shader, renderer) => {
        previous.call(material, shader, renderer);
        addHeightFog.call(material, shader, renderer);
      };
      material.customProgramCacheKey = () => `${previousKey()}|height-fog`;
      material.needsUpdate = true;
    }
  });
}
