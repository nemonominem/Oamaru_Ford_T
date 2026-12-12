/**
 * WebGL availability check, run once before the game mounts.
 *
 * three.js (r187) creates its renderer with a `webgl2` context only. When the
 * browser cannot provide one (WebGL switched off, GPU blocklisted, some
 * locked-down or remote browsers), `new THREE.WebGLRenderer()` throws inside
 * OamaruViewport's mount effect, React unmounts the whole tree and the player
 * sees an empty dark page. Checking up front lets main.tsx show a plain
 * explanation instead.
 */
export function hasWebGl2(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
