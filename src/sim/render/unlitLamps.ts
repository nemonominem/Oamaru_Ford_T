import * as THREE from 'three';

/**
 * C-182: a lamp that gives no light at a point costs next to nothing there. three.js works out the full shading of every
 * point and spot light for every pixel, also when the lamp is out (the ten street lamps and the two headlamps by day) or
 * too far away to reach (nearly every lamp at night), and then multiplies it by zero. It already knows which these are:
 * `directLight.visible`. This asks it first. The sum is the same, so the picture is the same; lights are neither removed
 * nor switched, so no shader has to be made again at dusk. Works for every material, whenever it is made.
 */
const CALL = 'RE_Direct( directLight,';

export function skipUnlit(chunk: string): string {
  let out = chunk;
  for (const kind of ['getPointLightInfo(', 'getSpotLightInfo(']) {
    const at = out.indexOf(CALL, out.indexOf(kind));
    // Another three.js version may word this differently: then its own code stays, slower but right.
    if (!out.includes(kind) || at < 0) return chunk;
    out = `${out.slice(0, at)}if ( directLight.visible ) ${out.slice(at)}`;
  }
  return out;
}

THREE.ShaderChunk.lights_fragment_begin = skipUnlit(THREE.ShaderChunk.lights_fragment_begin);
