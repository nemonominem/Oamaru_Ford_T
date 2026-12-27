/**
 * When each model comes over the link (C-197): one row for every file in public/models. Plain numbers, no three.js.
 *
 *   START (driver) -> Arthur (the lesson) -> the tree pictures -> who rides beside the driver -> everybody else, nearest to the car first
 *
 * The places are those of the tables that put the figures into the street, so a figure that moves there moves here. What stands in several
 * places counts by the nearest. A new model needs a row, or it does not compile; tests/loading.test.mjs holds what each moment may weigh.
 */
import type { ModelId } from './assetModels';
import { harbourRailAt, shunterArcLength } from './harbourRail';
import { PASSENGERS, type PassengerId } from './passengers';
import { COMPANY, firstFigures, type CompanyId, type DriverId } from './roster';
import { PIPER_START } from './piperLanding';
import { CAT_SPOTS } from './streetCats';
import { DOG_SPOTS } from './streetDogs';
import { GOOSE_SPOTS } from './streetGeese';
import { ROAD_OBSTRUCTIONS } from './terrain';
import { TROOPERS_MEMORIAL } from './troopersMemorial';

type Place = { x: number; z: number };

/** Where the car stands when the game opens (createInitialVehicleState). */
export const CAR_AT_START: Place = { x: -56, z: 0 };

const pickup = (id: PassengerId): Place[] => PASSENGERS.filter((p) => p.id === id).map((p) => ({ x: p.pickupX, z: p.pickupZ }));
const friend = (id: CompanyId): Place[] => COMPANY.filter((c) => c.id === id).map((c) => c.street);
const spots = (all: readonly (Place & { look: { model: ModelId } })[], model: ModelId): Place[] => all.filter((s) => s.look.model === model);
/** Carts and people are in every street from the first moment, the nearest beside the car. */
const everywhere: Place[] = [CAR_AT_START];
const train: Place[] = [harbourRailAt(shunterArcLength(0, false))];

/** Where each model is seen first; 'night': only once it is dark, fetched then (AnimalLook.comesLater). At the same distance the upper row goes first. */
export const FIRST_SEEN: Record<ModelId, readonly Place[] | 'night'> = {
  'horse-draught-1914': everywhere, // a cart without its horse is not shown
  'street-gentleman-1914': everywhere,
  'street-worker-1914': everywhere,
  'street-townswoman-1914': everywhere,
  'seated-man-1914': everywhere,
  'driver-arthur-1914': pickup('mechanic'),
  'driver-gilles-1914': friend('gilles'),
  'driver-archie-1914': friend('archie'),
  'driver-upperlip-1914': friend('upperlip'),
  'passenger-amanda-1914': friend('amanda'),
  'passenger-lady-1914': pickup('lady'),
  'passenger-schoolboy-1914': pickup('schoolboy'),
  'passenger-captain-1914': pickup('captain'),
  'passenger-sheep-1914': pickup('sheep'),
  'street-piper-1914': [PIPER_START],
  'cat-tabby': spots(CAT_SPOTS, 'cat-tabby'),
  'dog-farm': spots(DOG_SPOTS, 'dog-farm'),
  'dog-bibi': spots(DOG_SPOTS, 'dog-bibi'),
  'dog-teddy': spots(DOG_SPOTS, 'dog-teddy'),
  'dog-lili': spots(DOG_SPOTS, 'dog-lili'),
  'dog-satchi': spots(DOG_SPOTS, 'dog-satchi'),
  'dog-chloe': spots(DOG_SPOTS, 'dog-chloe'),
  'goose-grey': spots(GOOSE_SPOTS, 'goose-grey'),
  'loco-nzr-f-1914': train,
  'wagon-nzr-l-wool-1914': train,
  'wagon-nzr-l-grain-1914': train,
  'wagon-nzr-l-coal-1914': train,
  'memorial-statues-1905': [TROOPERS_MEMORIAL],
  'wheelbarrow-1914': ROAD_OBSTRUCTIONS.filter((o) => o.kind === 'wheelbarrow'),
  'kiwi-brown': 'night',
};

/** How far from the car it is first seen, m; what has no place comes last. */
export function firstSeenM(id: ModelId): number {
  const places = FIRST_SEEN[id];
  return places === 'night' ? Infinity : Math.min(...places.map((p) => Math.hypot(p.x - CAR_AT_START.x, p.z - CAR_AT_START.z)));
}

/** Everybody who is not among the first figures, nearest first. */
export function thenByDistance(driver: DriverId): ModelId[] {
  const first = firstFigures(driver);
  const ids = (Object.keys(FIRST_SEEN) as ModelId[]).filter((id) => !first.includes(id));
  return ids.map((id) => ({ id, m: firstSeenM(id) })).sort((a, b) => (a.m === b.m ? 0 : a.m - b.m)).map(({ id }) => id);
}
