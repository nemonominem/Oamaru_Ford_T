import * as THREE from 'three';

/**
 * C-139: what one rendered frame is made of. Builders label what they add with `tagKind()`; `measureRender()`
 * renders the frame once more and charges every draw call, shadow pass included, to its kind and subject.
 * Read by tools/visual/refshots.mjs through `__oamaruQa.renderBreakdown()`. No effect on the picture.
 */

/** Labels every direct child of `parent` that has no kind yet. Call it at the end of each building section. */
export function tagKind(parent: THREE.Object3D, kind: string): void {
  for (const child of parent.children) child.userData.kind ??= kind;
}

export interface DrawRow {
  key: string;
  calls: number;
  triangles: number;
  shadowCalls: number;
  shadowTriangles: number;
}

const NEAR_BANDS_M = [20, 50, 100, 200, Infinity];

function describe(object: THREE.Object3D): { kind: string; subject: string } {
  let subject = object;
  const nameOf = (o: THREE.Object3D) => (o.userData.subject as string | undefined) || o.name || o.type;
  for (let o: THREE.Object3D | null = object; o; o = o.parent) {
    subject = o;
    if (o.userData.kind) return { kind: o.userData.kind as string, subject: nameOf(subject) };
    if (!o.parent || (o.parent as THREE.Scene).isScene) break;
  }
  return { kind: 'untagged', subject: nameOf(subject) };
}

/** Which layer of the street a figure's mesh belongs to, to trace a changed picture (`compareDrawBudget({ whole })`). */
export const FIGURE_LAYERS = ['harness', 'carter', 'people', 'cart', 'horse', 'rider', 'fitting', 'sheep', 'other'] as const;
export function figureLayer(mesh: THREE.Mesh): string {
  if (mesh.userData.layer) return mesh.userData.layer as string;
  if (mesh.name === 'cart-harness') return 'harness';
  const material = Array.isArray(mesh.material) ? '' : mesh.material.name;
  if (material === 'street-people') return /^carter-/.test(mesh.parent?.name ?? '') ? 'carter' : 'people';
  if (material.startsWith('cart-')) return 'cart';
  for (let o: THREE.Object3D | null = mesh; o; o = o.parent) if (o.name === 'harnessed-horse') return 'horse';
  return 'other';
}

function partLabel(object: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material): string {
  const params = (geometry as unknown as { parameters?: Record<string, unknown> }).parameters;
  const dims = params
    ? Object.values(params).filter((v) => typeof v === 'number').slice(0, 6).map((v) => Math.round((v as number) * 100) / 100).join('x')
    : `${geometry.index ? geometry.index.count / 3 : (geometry.attributes.position?.count ?? 0) / 3}t`;
  const color = (material as THREE.MeshStandardMaterial).color;
  return `${object.name || '-'} ${geometry.type.replace('Geometry', '')}(${dims}) ${material.name || (color ? `#${color.getHexString()}` : material.type)}`;
}

export function measureRender(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const kinds = new Map<string, DrawRow>();
  const bands = new Map<string, DrawRow>();
  const subjects = new Map<string, DrawRow>();
  const parts = new Map<string, DrawRow>();
  const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
  const centre = new THREE.Vector3();
  const add = (map: Map<string, DrawRow>, key: string, calls: number, tris: number, shadow: boolean) => {
    let row = map.get(key);
    if (!row) map.set(key, (row = { key, calls: 0, triangles: 0, shadowCalls: 0, shadowTriangles: 0 }));
    if (shadow) {
      row.shadowCalls += calls;
      row.shadowTriangles += tris;
    } else {
      row.calls += calls;
      row.triangles += tris;
    }
  };

  const info = renderer.info.render;
  const draw = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (cam, scn, geometry, material, object, group) {
    const calls = info.calls;
    const triangles = info.triangles;
    draw.call(renderer, cam, scn, geometry, material, object, group);
    const dCalls = info.calls - calls;
    const dTris = info.triangles - triangles;
    const shadow = cam !== camera;
    const { kind, subject } = describe(object);
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const instances = (object as THREE.InstancedMesh).isInstancedMesh ? (object as THREE.InstancedMesh).boundingSphere : null;
    centre.copy((instances ?? geometry.boundingSphere!).center).applyMatrix4(object.matrixWorld);
    const d = centre.distanceTo(eye);
    const band = NEAR_BANDS_M.find((b) => d < b)!;
    add(kinds, kind, dCalls, dTris, shadow);
    add(bands, `${kind} <${band === Infinity ? 'far' : band}`, dCalls, dTris, shadow);
    add(subjects, `${kind}/${subject}`, dCalls, dTris, shadow);
    add(parts, `${kind}: ${partLabel(object, geometry, material)}`, dCalls, dTris, shadow);
  } as typeof renderer.renderBufferDirect;
  try {
    renderer.render(scene, camera);
  } finally {
    renderer.renderBufferDirect = draw;
  }

  const sorted = (map: Map<string, DrawRow>) =>
    [...map.values()].sort((a, b) => b.triangles + b.shadowTriangles - a.triangles - a.shadowTriangles);
  return {
    drawCalls: info.calls,
    triangles: info.triangles,
    kinds: sorted(kinds),
    bands: sorted(bands),
    subjects: sorted(subjects).slice(0, 60),
    parts: sorted(parts).slice(0, 90),
    partsByCalls: [...parts.values()].sort((a, b) => b.calls + b.shadowCalls - a.calls - a.shadowCalls).slice(0, 50),
  };
}

/**
 * Draws the same frame twice and compares the two pictures pixel by pixel. `changed` counts pixels where any channel
 * moved by more than `threshold` of 255; `worstBlock` is the most of them in any 16 x 16 pixels, because a missing
 * figure is a clump and lost sub-pixel parts are scattered. The proof that a saving in drawBudget.ts does not show.
 */
export function comparePictures(renderer: THREE.WebGLRenderer, drawA: () => void, drawB: () => void, pictures = true, threshold = 24) {
  const gl = renderer.getContext();
  const width = gl.drawingBufferWidth;
  const height = gl.drawingBufferHeight;
  const grab = (draw: () => void) => {
    draw();
    const triangles = renderer.info.render.triangles;
    const calls = renderer.info.render.calls;
    const px = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { px, triangles, calls, picture: pictures ? renderer.domElement.toDataURL('image/png') : '' };
  };
  const a = grab(drawA);
  const b = grab(drawB);
  let changed = 0;
  const blocks = new Uint16Array(Math.ceil(width / 16) * Math.ceil(height / 16));
  let largest = 0;
  for (let i = 0; i < a.px.length; i += 4) {
    const d = Math.max(Math.abs(a.px[i] - b.px[i]), Math.abs(a.px[i + 1] - b.px[i + 1]), Math.abs(a.px[i + 2] - b.px[i + 2]));
    if (d > threshold) {
      changed++;
      const p = i / 4;
      blocks[Math.floor((p % width) / 16) + Math.floor(Math.floor(p / width) / 16) * Math.ceil(width / 16)]++;
    }
    if (d > largest) largest = d;
  }
  const worstBlock = blocks.reduce((m, n) => Math.max(m, n), 0);
  const across = Math.ceil(width / 16);
  const at = blocks.indexOf(worstBlock);
  return {
    width,
    height,
    changed,
    share: changed / (width * height),
    largest,
    worstBlock,
    /** Middle of that block, in pixels from the top left. */
    worstAt: [(at % across) * 16 + 8, height - Math.floor(at / across) * 16 - 8],
    triangles: [a.triangles, b.triangles],
    calls: [a.calls, b.calls],
    pictures: [a.picture, b.picture],
  };
}
