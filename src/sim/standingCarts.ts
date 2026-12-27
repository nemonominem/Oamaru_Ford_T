import type { CartKindId } from './cartKinds';
import { behindKerb, type ThamesSide } from './thamesStreet';

/**
 * Carts left standing at the kerbs of Thames Street while the carter is inside, as in the photograph of about 1881 (REF-039), where
 * they stand along both sides. Which cart waits before which door is made up. One row a cart; terrain.ts makes each solid,
 * oamaruTraffic.ts draws it with its horse. Traffic keeps left: on the west side they head north, on the east side south.
 */
export interface StandingCart {
  id: string;
  kind: CartKindId;
  coat: 'bay' | 'chestnut' | 'grey';
  side: ThamesSide;
  /** Along the street, at the cart's axle. */
  z: number;
}

/** From the kerb to the middle of the cart: clear of the traffic beside the trees (THAMES_AVENUE). */
export const CART_FROM_KERB_M = 1.75;

export const STANDING_CARTS: readonly StandingCart[] = [
  { id: 'post-office', kind: 'grain', coat: 'bay', side: 'west', z: -19 },
  { id: 'itchen-corner', kind: 'bread', coat: 'grey', side: 'west', z: -49 },
  { id: 'tailor', kind: 'milk', coat: 'chestnut', side: 'east', z: -32 },
  { id: 'opera-house', kind: 'grain', coat: 'chestnut', side: 'west', z: 38 },
  { id: 'furniture-shop', kind: 'grain', coat: 'grey', side: 'east', z: 63 },
  { id: 'confectioner', kind: 'bread', coat: 'bay', side: 'east', z: 37 },
  { id: 'jeweller', kind: 'milk', coat: 'grey', side: 'east', z: 71 },
];

export const standingCartPlace = ({ side, z }: StandingCart): { x: number; z: number; yaw: number } => ({
  x: behindKerb(side, -CART_FROM_KERB_M), z, yaw: side === 'west' ? Math.PI : 0,
});
