import * as THREE from 'three';
import type { ArticulatedHumanRig } from './characterModels';
import { PIVOT_GAITS, pivotGaitPhase } from './gait';
import { KEEPER_POST, KEEPER_REST } from './railway';

/**
 * C-026: the crossing keeper of lower Thames Street (H-014). He waits by his hut; when the road closes he walks to
 * the kerb and holds a red flag out over the carriageway (after dark a red lamp), and he goes back when the last
 * wagon is over. A keeper with a flag or lamp is the ISSUES.md spec; his dress and colours are not documented.
 */
export interface CrossingKeeper {
  x: number;
  z: number;
  update: (dt: number, elapsed: number, closed: boolean, nightFactor: number, groundY: (x: number, z: number) => number) => void;
}

const FACE_ROAD = -Math.PI / 2;
const WALK_MPS = 1.5;

export function createCrossingKeeper(
  rig: ArticulatedHumanRig,
  track: <T extends { dispose: () => void }>(item: T) => T
): CrossingKeeper {
  // Hand frame: the forearm runs down local -y, so with the arm held out -y points over the road and +z points up.
  const hand = new THREE.Group();
  hand.position.set(0, -0.26, 0.03);
  rig.rightElbow.add(hand);
  const wood = track(new THREE.MeshStandardMaterial({ color: 0x6b5238, roughness: 0.85 }));
  const red = track(new THREE.MeshStandardMaterial({ color: 0xa8231d, roughness: 0.82, side: THREE.DoubleSide }));
  const flag = new THREE.Group();
  const staff = new THREE.Mesh(track(new THREE.CylinderGeometry(0.011, 0.013, 0.85, 6)), wood);
  staff.rotation.x = Math.PI / 2;
  staff.position.z = 0.3;
  const clothGeo = track(new THREE.PlaneGeometry(0.6, 0.46, 10, 1));
  clothGeo.rotateY(Math.PI / 2);
  clothGeo.rotateX(Math.PI / 2);
  clothGeo.translate(0, -0.3, 0);
  const cloth = new THREE.Mesh(clothGeo, red);
  cloth.position.z = 0.48;
  cloth.castShadow = true;
  const clothRest = Float32Array.from(clothGeo.attributes.position.array);
  flag.add(staff, cloth);

  const lamp = new THREE.Group();
  const lampBody = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.06, 0.07, 0.2, 10)),
    track(new THREE.MeshStandardMaterial({ color: 0x26251f, roughness: 0.6, metalness: 0.4 }))
  );
  const glassMat = track(new THREE.MeshStandardMaterial({ color: 0x5a1512, emissive: new THREE.Color(0xff2a14), roughness: 0.3 }));
  const glass = new THREE.Mesh(track(new THREE.SphereGeometry(0.062, 10, 8)), glassMat);
  lampBody.rotation.x = Math.PI / 2;
  lamp.position.z = -0.14;
  lamp.add(lampBody, glass);
  // One lens each way along the road.
  glass.scale.set(1.25, 0.8, 0.9);
  hand.add(flag, lamp);

  const gaitKey = {};
  const keeper: CrossingKeeper = {
    x: KEEPER_REST.x,
    z: KEEPER_REST.z,
    update: (dt, elapsed, closed, nightFactor, groundY) => {
      const goal = closed ? KEEPER_POST : KEEPER_REST;
      const dx = goal.x - keeper.x;
      const dz = goal.z - keeper.z;
      const left = Math.hypot(dx, dz);
      const step = Math.min(left, WALK_MPS * dt);
      if (left > 0.001) {
        keeper.x += (dx / left) * step;
        keeper.z += (dz / left) * step;
      }
      const walking = left > 0.05;
      const held = closed && !walking;
      rig.group.position.set(keeper.x, groundY(keeper.x, keeper.z), keeper.z);
      rig.group.rotation.y = walking ? Math.atan2(dx, dz) : FACE_ROAD;
      const phase = pivotGaitPhase(gaitKey, step, dt, PIVOT_GAITS.human, rig.group.scale.x, 0);
      const stride = walking ? Math.sin(phase) * PIVOT_GAITS.human.amp : 0;
      const ease = (from: number, to: number) => THREE.MathUtils.damp(from, to, 9, dt);
      rig.leftLeg.rotation.x = stride;
      rig.rightLeg.rotation.x = -stride;
      rig.leftKnee.rotation.x = walking ? Math.max(0, -Math.cos(phase)) * 0.48 : 0;
      rig.rightKnee.rotation.x = walking ? Math.max(0, Math.cos(phase)) * 0.48 : 0;
      rig.leftArm.rotation.x = ease(rig.leftArm.rotation.x, held ? -0.15 : -stride * 0.6 - 0.1);
      rig.leftElbow.rotation.x = ease(rig.leftElbow.rotation.x, held ? -0.9 : -0.2);
      rig.rightArm.rotation.x = ease(rig.rightArm.rotation.x, held ? -1.5 + Math.sin(elapsed * 2.1) * 0.05 : -0.12);
      rig.rightElbow.rotation.x = ease(rig.rightElbow.rotation.x, held ? -0.06 : -0.2);
      // He looks up the line for the train while he holds the road, and about him while he waits.
      rig.headPivot.rotation.y = Math.sin(elapsed * (held ? 0.9 : 0.5)) * (held ? 0.7 : 0.35);

      const night = nightFactor > 0.35;
      lamp.visible = night;
      flag.visible = !night;
      glassMat.emissiveIntensity = closed ? 3.2 : 0.15;
      if (flag.visible) {
        // Shaken out while he holds the road, rolled round the staff otherwise.
        cloth.scale.y = ease(cloth.scale.y, held ? 1 : 0.14);
        const p = clothGeo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const out = -clothRest[i * 3 + 1];
          p.setX(i, Math.sin(out * 9 - elapsed * 5) * 0.09 * out);
        }
        p.needsUpdate = true;
        clothGeo.computeVertexNormals();
      }
    },
  };
  return keeper;
}
