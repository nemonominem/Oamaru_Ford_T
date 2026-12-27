// C-116 (plans/visuals/OVERHAUL.md §2.2): the material library.
// getMaterial(token) returns one shared MeshStandardMaterial per token, created once and cached.
// All whitestone tokens share ONE neutral canvas (grain + joints) and one bump canvas; each token only
// tints it and sets roughness and relief, so the whole stone family reads as one material in several states.
// Stone UVs come from world position (courses stay the same height on every wall, whatever the box size),
// which removes the stretched horizontal bands the 16 Dec spike found on large facades.
import * as THREE from 'three';
import { MATERIAL_TOKENS, MaterialToken, PALETTE, SURFACE_PALETTE, SurfaceToken } from './palette';

export interface MaterialLibrary {
  get: (token: MaterialToken) => THREE.MeshStandardMaterial;
  /** Ground surface token over a canvas the builder supplies (C-116 part 2); one material per token. */
  getSurface: (token: SurfaceToken, map: THREE.Texture) => THREE.MeshStandardMaterial;
  /**
   * A flat token with a map the builder supplies (C-122: the shared fascia sign atlas). One material per
   * token; the first map given wins. With no map (Node tests, no canvas) it is the plain token.
   */
  getWithMap: (token: MaterialToken, map: THREE.Texture | null) => THREE.MeshStandardMaterial;
  /** Number of materials created so far (budget check: one per token used). */
  count: () => number;
  dispose: () => void;
}

function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Neutral whitestone canvas: near-white, low-contrast blocks, thin light lime joints, fine fossil grain.
// No colour lives here: the token's colour tints it. 512 px = 8 courses x 3 blocks (staggered).
function buildWhitestoneCanvases(): { albedo: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 512;
  const courses = 8;
  const blocks = 3;
  const rowH = size / courses;
  const colW = size / blocks;
  const albedo = document.createElement('canvas');
  albedo.width = albedo.height = size;
  const bump = document.createElement('canvas');
  bump.width = bump.height = size;
  const a = albedo.getContext('2d')!;
  const b = bump.getContext('2d')!;
  const rand = seeded(1883);

  // Mortar (lime): barely darker than the stone.
  a.fillStyle = 'rgb(226,221,210)';
  a.fillRect(0, 0, size, size);
  b.fillStyle = 'rgb(70,70,70)';
  b.fillRect(0, 0, size, size);

  const joint = 2;
  for (let r = 0; r < courses; r++) {
    const offset = (r % 2) * colW * 0.5 + (rand() - 0.5) * colW * 0.12;
    for (let c = -1; c <= blocks; c++) {
      const x0 = c * colW + offset + joint;
      const y0 = r * rowH + joint;
      const w = colW - joint * 2;
      const h = rowH - joint * 2;
      // Per-block tone: +-2.5 %, a hint warmer or cooler, never a band.
      const t = 247 + Math.floor((rand() - 0.5) * 12);
      const warm = Math.floor((rand() - 0.5) * 4);
      a.fillStyle = `rgb(${t + warm},${t - 1},${t - 4 - warm})`;
      a.fillRect(x0, y0, w, h);
      const bh = 178 + Math.floor((rand() - 0.5) * 16);
      b.fillStyle = `rgb(${bh},${bh},${bh})`;
      b.fillRect(x0, y0, w, h);
      // Fine fossil grain and tooling specks (small, low contrast).
      for (let g = 0; g < 70; g++) {
        const gx = x0 + rand() * w;
        const gy = y0 + rand() * h;
        const dark = rand() > 0.55;
        a.fillStyle = dark ? 'rgba(150,138,116,0.13)' : 'rgba(255,253,246,0.18)';
        a.fillRect(gx, gy, 1 + rand() * 2, 1 + rand() * 1.5);
        const bv = dark ? 150 : 205;
        b.fillStyle = `rgba(${bv},${bv},${bv},0.4)`;
        b.fillRect(gx, gy, 1 + rand() * 2, 1 + rand());
      }
      // Faint dust settled along the top of each course.
      const dust = a.createLinearGradient(0, y0, 0, y0 + h * 0.3);
      dust.addColorStop(0, 'rgba(160,146,120,0.08)');
      dust.addColorStop(1, 'rgba(160,146,120,0)');
      a.fillStyle = dust;
      a.fillRect(x0, y0, w, h * 0.3);
    }
  }
  return { albedo, bump };
}

// World-position UVs for stone: vertical faces use (along-wall, height), horizontal faces use (x, z).
function applyWorldStoneUv(mat: THREE.MeshStandardMaterial, tileM: number): void {
  const scale = { value: 1 / tileM };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uStoneScale = scale;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uStoneScale;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  vec4 stWorld = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    stWorld = instanceMatrix * stWorld;
  #endif
  stWorld = modelMatrix * stWorld;
  vec3 stN = normalize( mat3( modelMatrix ) * objectNormal );
  vec3 stA = abs( stN );
  vec2 stUv;
  if ( stA.y > 0.75 ) {
    stUv = stWorld.xz;
  } else if ( stA.x > stA.z ) {
    stUv = vec2( stWorld.z * sign( stN.x ), stWorld.y );
  } else {
    stUv = vec2( -stWorld.x * sign( stN.z ), stWorld.y );
  }
  stUv *= uStoneScale;
  #ifdef USE_MAP
    vMapUv = stUv;
  #endif
  #ifdef USE_BUMPMAP
    vBumpMapUv = stUv;
  #endif`
      );
  };
  mat.customProgramCacheKey = () => 'world-stone-uv';
}

export function createMaterialLibrary(opts: { maxAnisotropy: number }): MaterialLibrary {
  const cache = new Map<MaterialToken, THREE.MeshStandardMaterial>();
  const owned: { dispose: () => void }[] = [];
  let stoneMaps: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } | null = null;

  const getStoneMaps = () => {
    if (stoneMaps) return stoneMaps;
    const { albedo, bump } = buildWhitestoneCanvases();
    const make = (canvas: HTMLCanvasElement, isColor: boolean) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = Math.min(8, opts.maxAnisotropy);
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      owned.push(tex);
      return tex;
    };
    stoneMaps = { map: make(albedo, true), bump: make(bump, false) };
    return stoneMaps;
  };

  const get = (token: MaterialToken): THREE.MeshStandardMaterial => {
    const cached = cache.get(token);
    if (cached) return cached;
    const p = PALETTE[token];
    if (!p) throw new Error(`Unknown material token: ${token}`);
    const mat = new THREE.MeshStandardMaterial({
      color: p.color,
      roughness: p.roughness,
      metalness: 0.01,
    });
    if (p.canvas === 'whitestone') {
      const maps = getStoneMaps();
      mat.map = maps.map;
      mat.bumpMap = maps.bump;
      mat.bumpScale = p.bumpScale;
      // Every stone reads shade from its corners, so that all share one shader program: see lightCorners().
      mat.vertexColors = true;
      // One tile of the canvas holds 8 courses.
      applyWorldStoneUv(mat, p.courseM * 8);
    }
    mat.name = `lib:${token}`;
    cache.set(token, mat);
    owned.push(mat);
    return mat;
  };

  const surfaceCache = new Map<SurfaceToken, THREE.MeshStandardMaterial>();
  const getSurface = (token: SurfaceToken, map: THREE.Texture): THREE.MeshStandardMaterial => {
    const cached = surfaceCache.get(token);
    if (cached) return cached;
    const e = SURFACE_PALETTE[token];
    if (!e) throw new Error(`Unknown surface token: ${token}`);
    const mat = new THREE.MeshStandardMaterial({
      color: e.tint,
      map,
      roughness: e.roughness,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: e.layer,
      polygonOffsetUnits: e.layer,
    });
    mat.name = `lib:${token}`;
    surfaceCache.set(token, mat);
    owned.push(mat);
    return mat;
  };

  const mappedCache = new Map<MaterialToken, THREE.MeshStandardMaterial>();
  const getWithMap = (token: MaterialToken, map: THREE.Texture | null): THREE.MeshStandardMaterial => {
    if (!map) return get(token);
    const cached = mappedCache.get(token);
    if (cached) return cached;
    const p = PALETTE[token];
    if (!p) throw new Error(`Unknown material token: ${token}`);
    const mat = new THREE.MeshStandardMaterial({ color: p.color, map, roughness: p.roughness, metalness: 0.01 });
    mat.name = `lib:${token}+map`;
    mappedCache.set(token, mat);
    owned.push(mat);
    return mat;
  };

  return {
    get,
    getSurface,
    getWithMap,
    count: () => cache.size + surfaceCache.size + mappedCache.size,
    dispose: () => {
      owned.forEach((o) => o.dispose());
      cache.clear();
      surfaceCache.clear();
      mappedCache.clear();
      stoneMaps = null;
    },
  };
}

/**
 * Swap a built group's legacy materials for library tokens (C-116 proof-of-concept block only).
 * Materials not named in `remap` are left as they are (joinery, glass, signs, iron).
 */
export function applyLibraryMaterials(
  root: THREE.Object3D,
  remap: ReadonlyMap<THREE.Material, MaterialToken>,
  library: MaterialLibrary
): number {
  let swapped = 0;
  const swap = (m: THREE.Material): THREE.Material => {
    const token = remap.get(m);
    if (!token) return m;
    swapped += 1;
    return library.get(token);
  };
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  return swapped;
}

/** Meshes of the library's stone that bring no shade of their own (a `color` attribute) get white corners. Once, when the town is built. */
export function lightCorners(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.geometry.attributes.color) return;
    const stone = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).some((m) => m.name.startsWith('lib:') && (m as THREE.MeshStandardMaterial).vertexColors);
    if (stone) mesh.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count * 3).fill(1), 3));
  });
}

export { MATERIAL_TOKENS };
