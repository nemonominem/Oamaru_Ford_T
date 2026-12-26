// Draws the openings that openings.ts lays out (U-041): one mesh of rectangles for a building, on the shared material that finds the
// rooms behind them, and what stands out from the wall as a few flat faces: stone sills, a shop's stallboard, the leaves of the doors.
import * as THREE from 'three';
import { KINDS, TRIMS, type Opening } from '../openings';
import type { OpeningsTable } from './openingsMaterial';

/** The rectangle reaches this far past the surround, so that the surround's outer side shows from an angle. */
const MARGIN_M = 0.13;

/** Faces gathered for one mesh, in a wall's own axes: u to the right, y up, z out. */
class Faces {
  readonly at: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly ids: number[] = [];
  quad(o: Opening, corners: readonly (readonly [number, number, number])[], uv: readonly (readonly [number, number])[], id?: number): void {
    const { x, y, z, nx, nz } = o.frame;
    const world = corners.map(([u, up, out]) => [x + u * nz + out * nx, y + up, z - u * nx + out * nz]);
    const [a, b, c] = world;
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const len = Math.hypot(n[0], n[1], n[2]);
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.at.push(...world[i]);
      this.normals.push(n[0] / len, n[1] / len, n[2] / len);
      this.uvs.push(...uv[i]);
      if (id !== undefined) this.ids.push(id);
    }
  }
  /** A box against the wall; the face at the wall is left out, and `skip` names others nobody sees. */
  box(o: Opening, u0: number, u1: number, y0: number, y1: number, z0: number, z1: number, skip = ''): void {
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
    this.quad(o, [[u0, y0, z1], [u1, y0, z1], [u1, y1, z1], [u0, y1, z1]], uv);
    if (!skip.includes('l')) this.quad(o, [[u0, y0, z0], [u0, y0, z1], [u0, y1, z1], [u0, y1, z0]], uv);
    if (!skip.includes('r')) this.quad(o, [[u1, y0, z1], [u1, y0, z0], [u1, y1, z0], [u1, y1, z1]], uv);
    if (!skip.includes('t')) this.quad(o, [[u0, y1, z1], [u1, y1, z1], [u1, y1, z0], [u0, y1, z0]], uv);
    if (!skip.includes('b')) this.quad(o, [[u0, y0, z0], [u1, y0, z0], [u1, y0, z1], [u0, y0, z1]], uv);
  }
  geometry(): THREE.BufferGeometry | null {
    if (!this.at.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    if (this.ids.length) g.setAttribute('opening', new THREE.Float32BufferAttribute(this.ids, 1));
    return g;
  }
}

function pane(faces: Faces, o: Opening, table: OpeningsTable, red: boolean): void {
  const t = TRIMS[KINDS[o.kind].trim];
  const [hh, mid] = [(o.y1 - o.y0) / 2, (o.y0 + o.y1) / 2];
  const [w, top] = [o.w / 2 + t.jambM + MARGIN_M, hh + t.jambM + MARGIN_M];
  const corners = [[-w, -hh], [w, -hh], [w, top], [-w, top]] as const;
  faces.quad(o, corners.map(([u, y]) => [o.u + u, mid + y, t.proudM] as const), corners, table.add(o, red));
}
/** The rectangles alone, for a builder that merges them with its own. */
export function openingPanes(list: readonly Opening[], table: OpeningsTable, redJoinery: boolean): THREE.BufferGeometry {
  const faces = new Faces();
  for (const o of list) pane(faces, o, table, redJoinery);
  return faces.geometry()!;
}

export interface OpeningMaterials {
  openings: THREE.Material;
  stone: THREE.Material;
  /** Stallboards under shop windows. */
  joinery: THREE.Material;
}

/** Everything drawn for these openings, at most one mesh to a material. */
export function buildOpenings(list: readonly Opening[], table: OpeningsTable, materials: OpeningMaterials, redJoinery: boolean, name: string): { meshes: THREE.Mesh[]; geometries: THREE.BufferGeometry[] } {
  const [panes, stone, timber] = [new Faces(), new Faces(), new Faces()];
  for (const o of list) {
    const k = KINDS[o.kind];
    const t = TRIMS[k.trim];
    const hw = o.w / 2;
    pane(panes, o, table, redJoinery);
    const onGround = o.y0 < 0.3;
    if (t.sill && !onGround) {
      // Seen from above on the ground floor, from below on the others.
      stone.box(o, o.u - hw - t.jambM - 0.06, o.u + hw + t.jambM + 0.06, o.y0 - 0.15, o.y0, 0, t.proudM + (k.trim === 'cut' ? 0.26 : 0.1), o.storey === 0 ? 'b' : '');
    } else if (o.kind === 'shop window') {
      const foot = o.y0 - KINDS[o.kind].y0;
      const side = hw + t.jambM;
      timber.box(o, o.u - side, o.u + side, foot - 0.3, o.y0 - 0.05, 0, t.proudM - 0.03, 'tb');
      timber.box(o, o.u - side - 0.03, o.u + side + 0.03, o.y0 - 0.07, o.y0, 0, t.proudM + 0.06, 'b');
    }
  }
  const meshes: THREE.Mesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  for (const [faces, material, part] of [[panes, materials.openings, 'openings'], [stone, materials.stone, 'sills'], [timber, materials.joinery, 'stallboards']] as const) {
    const g = faces.geometry();
    if (!g) continue;
    geometries.push(g);
    const mesh = new THREE.Mesh(g, material);
    mesh.name = `${name}: ${part}`;
    mesh.receiveShadow = true;
    meshes.push(mesh);
  }
  return { meshes, geometries };
}
