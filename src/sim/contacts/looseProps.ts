/**
 * C-098: the street props the car can knock about, as bodies: which meshes move together, their solid shapes and weight.
 *
 * Shapes are the drawn ones (sizes and places in the prop group's own frame), so what is hit is what is seen: goods from
 * streetGoods.ts, the rest from oamaruWorld.ts. Weights of the rest are estimates, not sourced facts: they set how a prop
 * flies, nothing on screen states them.
 *
 * No DOM, no three.js.
 */
import { GOODS, GOODS_GROUPS, goodsBox, type GoodsGroupId } from '../streetGoods';
import { ROAD_REPAIR } from '../roadRepair';
import { ROAD_OBSTRUCTIONS, sampleFootprintGround, type RoadObstruction } from '../terrain';

export type PropShape =
  | { kind: 'box'; at: [number, number, number]; half: [number, number, number]; yaw?: number; tiltZ?: number }
  | { kind: 'upright'; at: [number, number, number]; halfHeight: number; radius: number }
  | { kind: 'lying'; at: [number, number, number]; halfLength: number; radius: number };

export interface PropPart {
  /** Children of the prop's drawn group that move with this body, by index; 'all' for the whole group. */
  meshes: readonly number[] | 'all';
  massKg: number;
  /** How fast it loses its way, per second, over and above the friction under it; a heap of stone digs in. Default 0.15. */
  drag?: number;
  shapes: readonly PropShape[];
}

const { trestle } = ROAD_REPAIR;

const churn = (x: number, z: number, first: number): PropPart => ({
  meshes: [first, first + 1],
  massKg: 35,
  shapes: [{ kind: 'upright', at: [x, 0.37, z], halfHeight: 0.37, radius: 0.17 }],
});

/**
 * C-159: goods come from streetGoods.ts. Each thing of a group is a body of its own, the box it is drawn in, at the
 * weight the table gives, so a stack comes apart when it is hit. Mesh i of the drawn group is item i of the table.
 */
const goods = (group: GoodsGroupId): PropPart[] =>
  GOODS_GROUPS[group].items.map((item, i) => {
    const box = goodsBox(item);
    return { meshes: [i], massKg: GOODS[item.kind].massKg, shapes: [{ kind: 'box', at: box.at, half: box.half, yaw: box.yaw }] };
  });

export const LOOSE_PROP_PARTS: Readonly<Record<RoadObstruction['kind'], readonly PropPart[]>> = {
  'grain-sacks': goods('grain-sacks'),
  'sack-truck': goods('sack-truck'),
  'packing-cases': goods('packing-cases'),
  'wool-bales': goods('wool-bales'),
  'wool-bale': goods('wool-bale'),
  wheelbarrow: [{
    meshes: 'all', massKg: 32,
    shapes: [
      { kind: 'box', at: [0, 0.45, 0.02], half: [0.31, 0.15, 0.43] },
      { kind: 'box', at: [0, 0.24, 0.6], half: [0.05, 0.24, 0.22] },
      { kind: 'box', at: [0, 0.15, -0.3], half: [0.26, 0.15, 0.03] },
      { kind: 'box', at: [0, 0.52, -0.65], half: [0.28, 0.04, 0.28] },
    ],
  }],
  // C-175: the trestle flies with its lantern; the heap behind it is half a ton of stone and stops a car.
  'road-repair': [
    {
      meshes: [0, 1], massKg: ROAD_REPAIR.trestle.massKg,
      shapes: [
        { kind: 'box', at: [0, trestle.rail.middleY, trestle.z], half: [trestle.rail.length / 2, trestle.rail.height / 2, trestle.rail.thick / 2] },
        ...[-trestle.legs.x, trestle.legs.x].map((x): PropShape => (
          { kind: 'box', at: [x, 0.4, trestle.z], half: [trestle.legs.section / 2, 0.4, trestle.legs.footSpread] })),
      ],
    },
    {
      meshes: [2, 3], massKg: ROAD_REPAIR.heap.massKg, drag: ROAD_REPAIR.heap.drag,
      shapes: [{
        kind: 'box', at: [ROAD_REPAIR.heap.at[0], ROAD_REPAIR.heap.height * 0.36, ROAD_REPAIR.heap.at[1]],
        half: [ROAD_REPAIR.heap.halfLength * 0.75, ROAD_REPAIR.heap.height * 0.36, ROAD_REPAIR.heap.halfWidth * 0.72],
      }],
    },
  ],
  'milk-churns': [churn(-0.22, -0.12, 0), churn(0.24, -0.05, 2), churn(0.02, 0.28, 4)],
  'dray-spill': [{
    meshes: 'all', massKg: 70,
    shapes: [
      { kind: 'box', at: [0.02, 0.0375, -0.4], half: [0.9, 0.0375, 0.1125], yaw: 0.05 },
      { kind: 'box', at: [0.1, 0.0375, 0.38], half: [0.9, 0.0375, 0.1125], yaw: -0.07 },
      { kind: 'box', at: [0.55, 0.168, 0], half: [0.36, 0.168, 0.24] },
      { kind: 'box', at: [-0.03, 0.2, -0.04], half: [0.88, 0.0375, 0.1125], yaw: 0.12, tiltZ: 0.188 },
    ],
  }],
  branch: [{
    meshes: 'all', massKg: 45,
    shapes: [
      { kind: 'lying', at: [0, 0.16, 0], halfLength: 0.9, radius: 0.12 },
      { kind: 'box', at: [0.5, 0.3, 0], half: [0.3, 0.26, 0.3] },
    ],
  }],
};

/**
 * Where a prop's body waits. oamaruWorld.ts sinks a prop to the lowest ground under it so that no edge floats on a slope; a
 * body sunk like that is jammed in the ground, so it waits on the highest ground instead, a few centimetres up on a hill.
 * The mesh stays as drawn until the prop is first moved (render/loosePropMeshes.ts).
 */
export function loosePropStart(o: RoadObstruction): { x: number; y: number; z: number; yaw: number } {
  const across = o.radius * 2.2;
  const g = sampleFootprintGround(o.x, o.z, across, across, o.yaw, 0.08);
  return { x: o.x, y: g.floorY + 0.005, z: o.z, yaw: o.yaw };
}

export { ROAD_OBSTRUCTIONS as LOOSE_PROPS };
