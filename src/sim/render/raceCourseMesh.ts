import * as THREE from 'three';
import { COURSE, COURSE_ROPES, type CourseRope } from '../raceCourse';
import { Pieces } from './streetGoodsMesh';

const POST = new THREE.Color(0x7a6a52);
const HEMP = new THREE.Color(0xb7a076);

/** One stretch of rope with its posts, on the ground as it lies. The last post belongs to the next stretch, if there is one. */
function stretch(rope: CourseRope, ground: (x: number, z: number) => number, pieces: Pieces): void {
  const { postM, ropeM } = COURSE;
  const [dx, dz] = [rope.to[0] - rope.from[0], rope.to[1] - rope.from[1]];
  const long = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(long / postM.every));
  const at = (t: number) => {
    const [x, z] = [rope.from[0] + dx * t, rope.from[1] + dz * t];
    return new THREE.Vector3(x, ground(x, z), z);
  };
  const yaw = Math.atan2(dx, dz);
  for (let i = 0; i <= n; i++) {
    const p = at(i / n);
    if (i < n || !COURSE_ROPES.some((r) => r.from[0] === rope.to[0] && r.from[1] === rope.to[1])) {
      pieces.box(p.x, p.y + postM.high / 2 - 0.05, p.z, postM.thick, postM.high + 0.1, postM.thick, POST);
    }
    if (i === n) break;
    const q = at((i + 1) / n);
    for (const h of ropeM.at) {
      const points = [p.clone().setY(p.y + h), p.clone().lerp(q, 0.5).setY((p.y + q.y) / 2 + h - ropeM.sag), q.clone().setY(q.y + h)];
      for (let k = 0; k < 2; k++) {
        const [a, b] = [points[k], points[k + 1]];
        const run = new THREE.BoxGeometry(ropeM.thick, ropeM.thick, a.distanceTo(b)).toNonIndexed();
        // Its two ends are never seen: six corners a side, the ends last.
        const side = new THREE.BufferGeometry();
        for (const name of ['position', 'normal']) side.setAttribute(name, new THREE.Float32BufferAttribute(run.attributes[name].array.slice(0, 72), 3));
        const pitch = Math.asin((a.y - b.y) / a.distanceTo(b));
        side.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).setPosition(a.clone().lerp(b, 0.5)));
        pieces.add(side, HEMP);
      }
    }
  }
}

/** The ropes of the course: one mesh for each, so that those out of view are not drawn. `rails` are those across the railway. */
export function buildRaceCourse(ground: (x: number, z: number) => number, material: THREE.Material): { group: THREE.Group; rails: THREE.Mesh[] } {
  const group = new THREE.Group();
  group.name = 'race-course';
  const rails: THREE.Mesh[] = [];
  for (const rope of COURSE_ROPES) {
    const pieces = new Pieces();
    stretch(rope, ground, pieces);
    const mesh = new THREE.Mesh(pieces.done(), material);
    mesh.name = `course-rope-${rope.id}`;
    mesh.receiveShadow = true;
    if (rope.overRails) rails.push(mesh);
    group.add(mesh);
  }
  return { group, rails };
}
