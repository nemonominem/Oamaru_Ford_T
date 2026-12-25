// The cast: everybody who can be in the player's car, one row each, and the rules that follow from it. The start card reads
// it for "Who is playing?", the car for who is at the wheel, company.ts for who stands in the street and who rides along,
// the harbour for who climbs out. No scene may name a character: a new person or dog is a new row here.
//
//   DRIVERS   rows with `drives` whose figure is finished (`playable`)
//   company   friends and dogs: picked up in the street and set down again, with no destination
//   fares     PASSENGERS (passengers.ts): the townspeople with somewhere to go
//
// One person is in one place: whereabouts() is the only answer to where a character is.
import type { ModelId } from './assetModels';
import type { PassengerId, PassengerRideEvent } from './passengers';
import type { Rider, RiderKind } from './seating';
import type { TrialMode } from './types';

/** Friends and dogs. Fares have their own ids (PassengerId). */
export type CompanyId = 'gilles' | 'amanda' | 'bibi' | 'teddy';
export type CharacterId = CompanyId | PassengerId;
/** Who can hold the wheel, now or when their figure is ready. */
export type DriverId = 'gilles' | 'amanda';

export type RideEvent = Exclude<PassengerRideEvent, 'race_pressure'>;

/** The figure of a person: one model for the wheel, the bench and the street. */
export interface PersonFigure {
  model: ModelId;
  /** organic.height of the model's spec. */
  heightM: number;
  /** Where on a seat this figure sits if not in the middle, metres (+X left, +Z forward), and how far the legs stretch. */
  onSeat?: { dx: number; dz: number; legReach: number };
}

export interface StreetPlace {
  x: number;
  z: number;
  yaw: number;
  label: string;
  /** Where "Drive here" puts the car. */
  approach: { x: number; z: number; yaw: number };
}

export interface CompanyRow {
  id: CompanyId;
  name: string;
  kind: RiderKind;
  /** A few words under the name, on the start card and the map. */
  about: string;
  mapInitial: string;
  /** Audio role (audio.ts); a dog barks and its words are subtitles. */
  voiceRole: string;
  /** People: their figure and their own place. A dog's look and place are its row in DOG_SPOTS (streetDogs.ts), by the same id. */
  figure?: PersonFigure;
  street: StreetPlace;
  greeting: readonly string[];
  farewell: readonly string[];
  /** What they say along the way. `{driver}` is the name of whoever drives. */
  remarks: Readonly<Record<RideEvent, readonly string[]>>;
  /** Climbing out of the harbour with the driver (harbourPlunge.ts). */
  surfacing: readonly string[];
  /** Can take the wheel. `playable` only when the figure is finished: own arms and hands with a grip (tests/roster.test.mjs). */
  drives?: { id: DriverId; portrait: string; playable: boolean };
}

/** Dogs share one voice: what a passer-by might make of it. */
const DOG_REMARKS: CompanyRow['remarks'] = {
  bump: ['Wuff!', 'Rrr-wuff.', 'Wuff? Wuff!', 'Arf!'],
  speeding: ['Wuff! Wuff! Wuff!', 'Arf-arf-arf!', 'Wuff-wuff, wuff!', 'Aroo!'],
  horn: ['Aroo-oo!', 'Wuff! Wuff!', 'Arf! Aroo!', 'Rrr. Wuff!'],
  skid: ['Yip!', 'Wuff?', 'Yip-yip!', 'Rrrr.'],
  near_piper: ['Aroo-oo-oo!', 'Wuff! Aroo!', 'Aroo?', 'Rrr-aroo!'],
  slow_cruise: ['Wuff.', 'Hff.', 'Arf?', 'Wuff, wuff.'],
};
const dogSurfacing = (name: string) => [
  `${name} is ashore first and waits for you before shaking.`,
  `${name} paddles past, nose up, as if this had been the plan.`,
  `${name} shakes the harbour out over your boots.`,
];
const villaRoad = (x: number): StreetPlace => ({
  x, z: 188.2, yaw: Math.PI / 2, label: 'Cape Wanbrow road, by the villas', approach: { x: x - 9, z: 192, yaw: Math.PI / 2 },
});
const dog = (id: 'bibi' | 'teddy', name: string, about: string, x: number): CompanyRow => ({
  id, name, about, kind: 'dog', mapInitial: name[0], voiceRole: 'Dog', street: villaRoad(x),
  greeting: ['Wuff!', 'Arf! Arf!', 'Wuff-wuff!'], farewell: ['Wuff.', 'Arf!', 'Hff.'],
  remarks: DOG_REMARKS, surfacing: dogSurfacing(name),
});

export const COMPANY: readonly CompanyRow[] = [
  {
    id: 'gilles',
    name: 'Gilles',
    kind: 'person',
    about: 'Linen motoring coat, no hat',
    mapInitial: 'G',
    voiceRole: 'Gilles',
    figure: { model: 'driver-gilles-1914', heightM: 1.78, onSeat: { dx: -0.035, dz: -0.06, legReach: 0.5 } },
    street: { x: -40.2, z: 8.3, yaw: -Math.PI / 2, label: 'Harbour Street, near the start', approach: { x: -48, z: 3, yaw: Math.PI / 2 } },
    drives: { id: 'gilles', portrait: 'portraits/gilles.jpg', playable: true },
    greeting: ['Room for one more? I promise not to touch the levers.', 'Good timing. I was about to walk, which nobody wants.', 'Thank you. I shall only give directions if asked.'],
    farewell: ['This will do nicely. Mind how you go.', 'I will walk from here and call it exercise.', 'Many thanks. The motor and I both needed that.'],
    remarks: {
      bump: ['The road was there before us, {driver}.', 'I felt that one in my collar.', 'I shall note that one down on the map.', 'Everything still attached? Good.'],
      speeding: ['I had thought of this as a quiet outing.', 'The hedges have started to blur, {driver}.', 'She will do it. The question is whether I will.', 'Remarkable. I can hear my own coat.'],
      horn: ['That should bring them to their windows.', 'A clear statement, clearly made.', 'I believe the horse disagrees.', 'Once is information. Twice is conversation.'],
      skid: ['Interesting. We are now going sideways.', 'The back seems to have its own opinion.', 'Steer where you would like to be, {driver}.', 'I had not planned to see that wall so closely.'],
      near_piper: ['A wide berth, I think. He is armed with a tune.', 'He plays better when nobody aims at him.', 'Gently past. He has only the two lungs.', 'You hear him well before you see him. That is the design.'],
      slow_cruise: ['One sees so much more at this speed.', 'Look at that stone. It takes the light very well.', 'I could sit here all afternoon, and I believe I shall.', 'She runs sweetly when nobody asks too much of her.', 'You have a light hand with her, {driver}.'],
    },
    surfacing: [
      "Gilles surfaces beside you. 'I had wondered how deep it was.'",
      "Gilles wrings out a coat sleeve. 'Linen dries quickly. That is the best I can say.'",
      "Gilles finds the ladder first. 'After you, {driver}. You seem in a hurry today.'",
    ],
  },
  {
    id: 'amanda',
    name: 'Amanda',
    kind: 'person',
    about: 'Summer dress with dots and cherries',
    mapInitial: 'A',
    voiceRole: 'Amanda',
    figure: { model: 'passenger-amanda-1914', heightM: 1.62 },
    street: { x: -42.6, z: 8.3, yaw: -Math.PI / 2, label: 'Harbour Street, near the start', approach: { x: -48, z: 3, yaw: Math.PI / 2 } },
    drives: { id: 'amanda', portrait: 'portraits/amanda.jpg', playable: false },
    greeting: ['At last. I was starting to make friends with the lamp post.', 'Move over a little. No, the other way.', 'Lovely. Where are we going? No, do not tell me.'],
    farewell: ['Drop me here. I should like to arrive somewhere on purpose.', 'Thank you. I shall tell everyone it was the horses.', 'That was fun. Come back for me before dark.'],
    remarks: {
      bump: ['I believe the road is the flat part, {driver}.', 'Was that one for the collection?', 'Still here. Slightly further to the left, but still here.', 'The springs would like a word with you.', 'You found it. I knew you would.'],
      speeding: ['Lovely. I shall do my hair again when we stop.', 'Are we late, or is this simply how you drive?', 'I am not frightened. I am only holding on out of interest.', 'If you mean to fly, do warn me first.', 'At this rate we shall arrive before we set out.'],
      horn: ['Do it again, there is somebody who did not turn round.', 'It sounds like a goose with opinions.', 'Very musical. Is there a second note?', 'They heard you. I think everybody heard you.'],
      skid: ['Were we meant to be facing this way?', 'That was nearly a waltz.', 'I had a very good view of where we have been.', 'Do let the front of the motor go first.'],
      near_piper: ['Give him room. He needs all his breath.', 'I like the tune. I should like it better from further off.', 'Slowly past the piper, please. He startles.', 'He has not seen us. Or he has, and is playing louder.'],
      slow_cruise: ['This is the right speed for looking at things.', 'No hurry at all. I packed for the whole afternoon.', 'Isn’t it pleasant when all the wheels point the same way?', 'You drive quite nicely when you think nobody is watching.', 'I could get used to this. The seat, less so.', 'Somebody waved. I waved back for both of us.'],
    },
    surfacing: [
      "Amanda surfaces beside you. 'You did say you would show me the harbour.'",
      "Amanda, wringing out her hem: 'Next time I choose the road.'",
      "Amanda reaches the ladder first and holds out a hand. 'Mind the step. The other one, I mean.'",
    ],
  },
  dog('bibi', 'Bibi', 'Slim white poodle cross', -54),
  dog('teddy', 'Teddy', 'White poodle cross', -44),
];

export function companyRow(id: CompanyId): CompanyRow {
  return COMPANY.find((c) => c.id === id)!;
}

export function isCompany(id: string | null): id is CompanyId {
  return COMPANY.some((c) => c.id === id);
}

export type DriverRow = CompanyRow & { figure: PersonFigure; drives: NonNullable<CompanyRow['drives']> };
const canDrive = (c: CompanyRow): c is DriverRow => !!c.drives && !!c.figure;

/** Everybody who may be chosen at the start, in the order of the cards. */
export const DRIVERS: readonly DriverRow[] = COMPANY.filter(canDrive).filter((c) => c.drives.playable);
export const DEFAULT_DRIVER: DriverId = DRIVERS[0].drives.id;

export function driverRow(id: DriverId): DriverRow {
  return COMPANY.filter(canDrive).find((c) => c.drives.id === id)!;
}

/** A saved or typed-in driver, or the default when the name is unknown or that figure is not finished. */
export function validDriver(id: unknown): DriverId {
  return DRIVERS.find((c) => c.drives.id === id)?.drives.id ?? DEFAULT_DRIVER;
}

/** Friends and dogs as riders in the order they claim seats: people before dogs, each by when they got in. */
export function companyRiders(aboard: readonly CompanyId[]): Rider[] {
  const rows = aboard.map(companyRow);
  return [...rows.filter((r) => r.kind !== 'dog'), ...rows.filter((r) => r.kind === 'dog')].map(({ id, kind }) => ({ id, kind }));
}

export type RideAction = { kind: 'board' | 'unload'; id: CharacterId };

/**
 * What the passenger key does now. One key serves everybody, so the order is: a fare who has arrived gets out; whoever waits
 * here and fits gets in; a fare gets out early; the friend or dog who got in last gets out.
 */
export function rideAction(now: {
  fare: PassengerId | null;
  fareArrived: boolean;
  /** The nearest who waits within reach and for whom there is a seat. */
  waiting: CharacterId | null;
  aboard: readonly CompanyId[];
}): RideAction | null {
  if (now.fare && now.fareArrived) return { kind: 'unload', id: now.fare };
  if (now.waiting) return { kind: 'board', id: now.waiting };
  const out = now.fare ?? now.aboard.at(-1);
  return out ? { kind: 'unload', id: out } : null;
}

/** Of three remarks in a row, people make two and a dog one; each kind takes turns. */
export function whoSpeaks(aboard: readonly CompanyId[], n: number): CompanyRow | null {
  const rows = aboard.map(companyRow);
  const people = rows.filter((r) => r.kind !== 'dog');
  const dogs = rows.filter((r) => r.kind === 'dog');
  const pool = dogs.length && (n % 3 === 2 || !people.length) ? dogs : people;
  return pool.length ? pool[(pool === dogs && people.length ? Math.floor(n / 3) : n) % pool.length] : null;
}

export type Whereabouts = 'wheel' | 'aboard' | 'street';

/** Where a friend or a dog is. In the Race only Baa-bara rides, so everybody else watches from the street. */
export function whereabouts(id: CompanyId, driver: DriverId, aboard: readonly CompanyId[], trialMode: TrialMode): Whereabouts {
  if (id === driver) return 'wheel';
  return trialMode !== 'race' && aboard.includes(id) ? 'aboard' : 'street';
}

/** Puts the driver's name into a line. */
export const say = (line: string, driver: DriverId) => line.replaceAll('{driver}', driverRow(driver).name);
