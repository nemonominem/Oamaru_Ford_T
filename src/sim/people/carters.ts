/**
 * The men who drive the carts (U-068): one row per kind of cart. HISTORY.md H-087 says what is documented and what is assumed.
 *
 *   CART_KINDS[id].driver (cartKinds.ts: seat or floor, footboard)  \
 *   CARTERS[id] (this file: build, dress, how he holds the reins)    ->  streetPeople.carter()  ->  one street person who drives
 *
 * They are street people like any other: bodies from builds.ts, clothes from figure.ts, movement from driving.ts. A new cart needs
 * a new row here and nothing else. Plain data.
 */
import { FOOTBOARD_SLOPE, type CartKind, type CartKindId } from '../cartKinds';
import { HOLDS, type DriversPlace, type HoldId } from './driving';
import type { MannerId } from './motion';
import type { Dress } from './outfits';

export interface Carter {
  hold: HoldId;
  manner: MannerId;
  /** His own number: sets his pace of looking, breathing and riding the road. All different. */
  seed: number;
  dress: Omit<Dress, 'prop'>;
}

/** What he wears, and what his hands are shaped to: closed on the reins where his hold says they have one. */
export const dressOf = ({ hold, dress }: Carter): Dress => ({ ...dress, prop: (HOLDS[hold].reins as readonly number[]).includes(0) ? 'reins' : 'reinsInLeft' });

/** The driver's place on a cart, seen from the man on it. */
export function placeOn({ driver }: Pick<CartKind, 'driver'>): DriversPlace {
  if (driver.pose === 'stands') return { sits: false, soles: [0, 0], slope: 0 };
  return { sits: true, soles: [driver.soles[0] - driver.at[1], driver.soles[1] - driver.at[2]], slope: FOOTBOARD_SLOPE };
}

export const CARTERS: Record<CartKindId, Carter> = {
  /** Milkman on his feet in the float, clean apron, a rein in each hand over the front rail. */
  milk: {
    hold: 'standing', manner: 'worker', seed: 611,
    dress: {
      style: 'worker', build: 'man', top: 'waistcoat', cloth: 'navy', lower: 'charcoal', legs: 'trousers', hat: 'flatCap', hatCloth: 'steel',
      trim: 'shirtStripe', face: 'moustache', apron: 'apron', skin: 0xcf9a76, hair: 0x563a26,
    },
  },
  /** Baker's man, young and spare, upright on the roof's edge in the shop's white apron. */
  bread: {
    hold: 'bothHands', manner: 'worker', seed: 624,
    dress: {
      style: 'worker', build: 'manLean', top: 'waistcoat', cloth: 'heather', lower: 'steel', legs: 'trousers', hat: 'bowler', hatCloth: 'soot',
      trim: 'shirtCream', face: 'shaven', apron: 'apron', skin: 0xd8a886, hair: 0x3a271b,
    },
  },
  /** Carrier with a load of grain: old hat, waistcoat and moleskins, forearms on his thighs for the long road. */
  grain: {
    hold: 'onKnees', manner: 'farmer', seed: 637,
    dress: {
      style: 'farmer', build: 'manOld', top: 'waistcoat', cloth: 'umber', lower: 'moleskin', legs: 'trousers', hat: 'slouch', hatCloth: 'felt',
      trim: 'shirtBlue', face: 'beard', apron: null, skin: 0xc48d69, hair: 0x8d877e,
    },
  },
  /** Brewery drayman: a big man in shirt and braces under a leather apron, both reins in one hand. */
  brewery: {
    hold: 'leftHand', manner: 'worker', seed: 650,
    dress: {
      style: 'worker', build: 'manStout', top: 'shirt', cloth: 'umber', lower: 'dungaree', legs: 'trousers', hat: 'flatCap', hatCloth: 'brown',
      trim: 'shirtCream', face: 'walrus', apron: 'leather', skin: 0xcf9a76, hair: 0x453022,
    },
  },
};
