import type { CartKindId } from './cartKinds';
import { THAMES_CENTRE_X, behindKerb, type ThamesSide } from './thamesStreet';

/**
 * Carts left standing in Thames Street while the carter is inside: in the middle, between the two rows of trees, with their horses to the
 * north, as in REF-059; motor cars stand at the kerbs. The middle was the legal cab stand from 1892 and 1893 on (H-162). Which cart waits
 * where is made up. One row a cart; terrain.ts makes each solid, oamaruTraffic.ts draws it with its horse.
 */
export interface StandingCart {
  id: string;
  kind: CartKindId;
  coat: 'bay' | 'chestnut' | 'grey';
  /** From the middle of the street, east positive. */
  off: number;
  /** Along the street, at the cart's axle. */
  z: number;
}

/** Carts north of this stand on the course: they are led away for the Race. */
export const RACE_COURSE_SOUTH_Z = 9;
export const awayInRace = ({ z }: StandingCart): boolean => z < RACE_COURSE_SOUTH_Z;

export const STANDING_CARTS: readonly StandingCart[] = [
  { id: 'crossing', kind: 'grain', coat: 'bay', off: 0.4, z: -33.5 },
  { id: 'south-shops', kind: 'milk', coat: 'chestnut', off: -0.3, z: 21 },
  { id: 'opera-house', kind: 'grain', coat: 'chestnut', off: 0.2, z: 32 },
  { id: 'confectioner', kind: 'bread', coat: 'bay', off: -0.2, z: 41.5 },
  { id: 'courthouse', kind: 'bread', coat: 'grey', off: 0.3, z: 54 },
  { id: 'furniture-shop', kind: 'grain', coat: 'grey', off: 0, z: 65 },
  { id: 'jeweller', kind: 'milk', coat: 'grey', off: 0.3, z: 76 },
];

/** Motor cars left at the kerbs, their middle this far out. That they stood there in 1914 is a guess from REF-059, of the 1920s. */
export const CAR_FROM_KERB_M = 1.45;
export const STANDING_CARS: readonly { side: ThamesSide; z: number; coat: 'blue' | 'grey'; hood: 'up' | 'down' }[] = [
  { side: 'west', z: -36.5, coat: 'grey', hood: 'up' },
  { side: 'east', z: -15.5, coat: 'blue', hood: 'up' },
  { side: 'east', z: 61, coat: 'grey', hood: 'up' },
];
/** Traffic keeps left: on the west side they head north, on the east side south. */
export const standingCarPlace = ({ side, z }: (typeof STANDING_CARS)[number]): { x: number; z: number; yaw: number } => ({
  x: behindKerb(side, -CAR_FROM_KERB_M), z, yaw: side === 'west' ? Math.PI : 0,
});

/**
 * The Triumph of the photograph beside Searle's bus (H-123, REF-016), its rider astride with folded arms. The photograph names no
 * street; the bus's board names the Post Office as a stop, so he waits at its kerb. That place is a guess. Not there during the Race:
 * then he rides in it (rivalVehicles.ts).
 */
export const STANDING_MOTORCYCLE = { side: 'west', z: -27.5, fromKerbM: 1.1, yaw: Math.PI } as const;
export const standingMotorcyclePlace = (): { x: number; z: number; yaw: number } => ({
  x: behindKerb(STANDING_MOTORCYCLE.side, -STANDING_MOTORCYCLE.fromKerbM), z: STANDING_MOTORCYCLE.z, yaw: STANDING_MOTORCYCLE.yaw,
});

export const standingCartPlace = ({ off, z }: StandingCart): { x: number; z: number; yaw: number } => ({ x: THAMES_CENTRE_X + off, z, yaw: Math.PI });
