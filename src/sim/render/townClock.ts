// The Post Office's clocks (the tower of 1894, the clock of 1903): a dial on each side of the tower, their hands on the game's hour. The hands are the only thing that moves
// on any building, so they are never joined to it (joinStill.ts).
import * as THREE from 'three';

/** Shares of the dial's radius: length over and behind the pin, width, how far before the dial, m. */
const HANDS = { hour: { long: 0.6, tail: 0.12, wide: 0.075, out: 0.06 }, minute: { long: 0.86, tail: 0.16, wide: 0.05, out: 0.1 } } as const;

export interface TownClock {
  group: THREE.Group;
  /** Turns the hands of every dial: `hour` from 0 to 24. */
  show(hour: number): void;
}

/** One dial at each place, its radius `r`. */
export function buildTownClock(places: readonly { at: THREE.Matrix4; r: number }[], face: THREE.Material, iron: THREE.Material): TownClock {
  const group = new THREE.Group();
  const pivots: { hour: THREE.Group; minute: THREE.Group }[] = [];
  for (const { at, r } of places) {
    const dial = new THREE.Group();
    dial.applyMatrix4(at);
    const plate = new THREE.Mesh(new THREE.CircleGeometry(r, 32), face);
    plate.position.z = 0.02;
    dial.add(plate);
    const hands = Object.fromEntries(Object.entries(HANDS).map(([name, h]) => {
      const pivot = new THREE.Group();
      pivot.position.z = h.out;
      pivot.userData.moves = true;
      pivot.add(new THREE.Mesh(new THREE.PlaneGeometry(h.wide * r, (h.long + h.tail) * r).translate(0, ((h.long - h.tail) * r) / 2, 0), iron));
      dial.add(pivot);
      return [name, pivot];
    })) as { hour: THREE.Group; minute: THREE.Group };
    pivots.push(hands);
    group.add(dial);
  }
  return {
    group,
    show(hour) {
      for (const { hour: h, minute: m } of pivots) {
        h.rotation.z = -((hour % 12) / 12) * Math.PI * 2;
        m.rotation.z = -(hour % 1) * Math.PI * 2;
      }
    },
  };
}
