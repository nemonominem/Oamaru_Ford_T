// The cast: everybody who can be in the player's car, one row each, and the rules that follow from it. The start card reads
// it for "Who is playing?", the car for who is at the wheel, company.ts for who stands in the street and who rides along,
// the harbour for who climbs out. No scene may name a character: a new person or dog is a new row here.
//
//   DRIVERS   rows with `drives` whose figure is finished (`playable`)
//   PAIRS     two who are never apart: where one is, the other is
//   company   friends and dogs: picked up in the street and set down again, with no destination
//   fares     PASSENGERS (passengers.ts): the townspeople with somewhere to go
//
// One person is in one place: whereabouts() is the only answer to where a character is, claims() to which row they ride in.
import { addressed, type Addressed } from './address';
import { behindKerb } from './thamesStreet';
import type { ModelId } from './assetModels';
import type { TalkerId } from './driverLines';
import type { Walk } from './pairWalk';
import type { PassengerId, PassengerRideEvent } from './passengers';
import type { FigureClip } from './skinnedFigure';
import type { Claim, Rider, RiderKind } from './seating';
import { WANDERING, type SteeringManner } from './steeringManner';
import type { TrialMode } from './types';

/** Friends and dogs. Fares have their own ids (PassengerId). */
export type CompanyId = 'gilles' | 'amanda' | 'archie' | 'upperlip' | 'bibi' | 'teddy' | 'lili' | 'satchi' | 'chloe';
export type CharacterId = CompanyId | PassengerId;
/** Who can hold the wheel, now or when their figure is ready. */
export type DriverId = 'gilles' | 'amanda' | 'archie' | 'upperlip';

export type RideEvent = Exclude<PassengerRideEvent, 'race_pressure'>;

/** The figure of a person: one model for the wheel, the bench and the street. */
export interface PersonFigure {
  model: ModelId;
  /** organic.height of the model's spec. */
  heightM: number;
  /** Where on a seat this figure sits if not in the middle, metres (+X left, +Z forward), and how far the legs stretch. */
  onSeat?: { dx: number; dz: number; legReach: number };
  /** The clip while they stand in the street, if they have one of their own. */
  waits?: FigureClip;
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
  /** What the others call them, where it is not the name on the card. */
  called?: string;
  kind: RiderKind;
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
  drives?: {
    id: DriverId;
    /** What strangers take them for when they call out to the driver (address.ts). */
    addressed: Addressed;
    portrait: string;
    playable: boolean;
    /** Talks at the wheel, with lines of their own (driverLines.ts). */
    talks?: TalkerId;
    /** How their wheel moves by itself (steeringManner.ts). */
    manner?: SteeringManner;
  };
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
/** On the green south of the road (GREEN in dogPlay.ts); a car stops for them at its kerb. */
const wanbrowRoad = (x: number, z = 206): StreetPlace => ({
  x, z, yaw: Math.PI, label: 'Cape Wanbrow road', approach: { x: x + 5, z: Math.min(z - 5.6, 202.5), yaw: -Math.PI / 2 },
});
const WALKING_THE_DOGS: StreetPlace = { ...wanbrowRoad(-49), label: 'Walking the dogs, Cape Wanbrow road' };
const dog = (id: 'bibi' | 'teddy' | 'lili' | 'satchi' | 'chloe', name: string, x: number, z?: number): CompanyRow => ({
  id, name, kind: 'dog', mapInitial: name[0], voiceRole: 'Dog', street: wanbrowRoad(x, z),
  greeting: ['Wuff!', 'Arf! Arf!', 'Wuff-wuff!'], farewell: ['Wuff.', 'Arf!', 'Hff.'],
  remarks: DOG_REMARKS, surfacing: dogSurfacing(name),
});

export const COMPANY: readonly CompanyRow[] = [
  {
    id: 'gilles',
    name: 'Gilles',
    kind: 'person',
    mapInitial: 'G',
    voiceRole: 'Gilles',
    figure: { model: 'driver-gilles-1914', heightM: 1.78, onSeat: { dx: -0.035, dz: -0.06, legReach: 0.5 } },
    street: WALKING_THE_DOGS,
    drives: { id: 'gilles', addressed: 'man', portrait: 'portraits/gilles.jpg', playable: true },
    greeting: ['Room for two more? I promise not to touch the levers.', 'Good timing. We were about to walk back, which nobody wants.', 'Thank you. I shall only give directions if asked.'],
    farewell: ['This will do nicely. Mind how you go.', 'We will walk from here and call it exercise.', 'Many thanks. The motor and I both needed that.'],
    remarks: {
      bump: ['The road was there before us, {driver}.', 'I felt that one in my collar.', 'I shall note that one down on the map.', 'Everything still attached? Good.', 'Well, that was a firm introduction.', 'I believe the paintwork will remember that, {driver}.'],
      speeding: ['I had thought of this as a quiet outing.', 'The hedges have started to blur, {driver}.', 'She will do it. The question is whether I will.', 'Remarkable. I can hear my own coat.', 'The wind has taken a firm interest in my cap, {driver}.', 'I believe the levers are earning their wages today.'],
      horn: ['That should bring them to their windows.', 'A clear statement, clearly made.', 'I believe the horse disagrees.', 'Once is information. Twice is conversation.', 'A thorough announcement. The reed sounds in fine voice.', 'Quite loud enough to reach the next turn, {driver}.'],
      skid: ['Interesting. We are now going sideways.', 'The back seems to have its own opinion.', 'Steer where you would like to be, {driver}.', 'I had not planned to see that wall so closely.', 'That corner became considerably livelier than the map promised.', 'Well held, {driver}. We appear to be sharing the steering evenly.'],
      near_piper: ['A wide berth, I think. He is armed with a tune.', 'He plays better when nobody aims at him.', 'Gently past. He has only the two lungs.', 'You hear him well before you see him. That is the design.', 'Steady past. A bagpipe is rarely improved by surprise.', 'My ears will take a moment to catch up with the rest of us.'],
      slow_cruise: ['One sees so much more at this speed.', 'Look at that stone. It takes the light very well.', 'I could sit here all afternoon, and I believe I shall.', 'She runs sweetly when nobody asks too much of her.', 'You have a light hand with her, {driver}.', 'Even the engine sounds happier when we do not hurry her.', 'A very agreeable pace, {driver}. Good for keeping one’s thoughts in order.'],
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
    mapInitial: 'A',
    voiceRole: 'Amanda',
    figure: { model: 'passenger-amanda-1914', heightM: 1.62 },
    street: WALKING_THE_DOGS,
    drives: { id: 'amanda', addressed: 'woman', portrait: 'portraits/amanda.jpg', playable: true },
    greeting: ['At last. I was starting to make friends with the gorse.', 'Move over a little. No, the other way.', 'Lovely. Where are we going? No, do not tell me.'],
    farewell: ['Drop us here. I should like to arrive somewhere on purpose.', 'Thank you. I shall tell everyone it was the horses.', 'That was fun. Come back for us before dark.'],
    remarks: {
      bump: ['I believe the road is the flat part, {driver}.', 'Was that one for the collection?', 'Still here. Slightly further to the left, but still here.', 'The springs would like a word with you.', 'You found it. I knew you would.', 'That sounded rather more solid than necessary, {driver}.'],
      speeding: ['Lovely. I shall do my hair again when we stop.', 'Are we late, or is this simply how you drive?', 'I am not frightened. I am only holding on out of interest.', 'If you mean to fly, do warn me first.', 'At this rate we shall arrive before we set out.', 'My straw hat has decided it would prefer to travel behind us.', 'Brisk is a polite word for it, {driver}. I am enjoying the breeze, mostly.'],
      horn: ['Do it again, there is somebody who did not turn round.', 'It sounds like a goose with opinions.', 'Very musical. Is there a second note?', 'They heard you. I think everybody heard you.', 'Do spare the poor bulb, {driver}. It works harder than the brakes.', 'That had real conviction. Almost like an announcement from the front bench.'],
      skid: ['Were we meant to be facing this way?', 'That was nearly a waltz.', 'I had a very good view of where we have been.', 'Do let the front of the motor go first.', 'My side of the seat certainly saw a great deal of that turn.', 'Neatly caught, {driver}. I nearly forgot which side held the wheel.'],
      near_piper: ['Give him room. He needs all his breath.', 'I like the tune. I should like it better from further off.', 'Slowly past the piper, please. He startles.', 'He has not seen us. Or he has, and is playing louder.', 'Mind his elbows, {driver}. That tune takes up half the road.', 'I do admire his stamina. Even from here, I can feel it in my hat.'],
      slow_cruise: ['This is the right speed for looking at things.', 'No hurry at all. I packed for the whole afternoon.', 'Isn’t it pleasant when all the wheels point the same way?', 'You drive quite nicely when you think nobody is watching.', 'I could get used to this. The seat, less so.', 'Somebody waved. I waved back for both of us.', 'Walking pace suits us best, {driver}. Not a single hairpin out of place.', 'I quite like this steady purr. Even my hat ribbons have stopped flapping.'],
    },
    surfacing: [
      "Amanda surfaces beside you. 'You did say you would show me the harbour.'",
      "Amanda, wringing out her hem: 'Next time I choose the road.'",
      "Amanda reaches the ladder first and holds out a hand. 'Mind the step. The other one, I mean.'",
    ],
  },
  {
    // Not supposed to drink (H-105). He waits outside a hotel that has sold nothing stronger than tea since 1906 (H-010).
    id: 'archie',
    name: 'Archie Drysdale',
    called: 'Archie',
    kind: 'person',
    mapInitial: 'A',
    voiceRole: 'Archie',
    figure: { model: 'driver-archie-1914', heightM: 1.76, waits: 'waitSway' },
    street: { x: -42, z: 9.8, yaw: Math.PI, label: 'The wharf road, outside the Criterion', approach: { x: -36, z: 4.4, yaw: -Math.PI / 2 } },
    drives: { id: 'archie', addressed: 'man', portrait: 'portraits/archie.jpg', playable: true, talks: 'archie', manner: WANDERING },
    greeting: [
      'A motor! And not one question about my breath. You are a saint, whoever you are.',
      'I was only resting against the building. It looked tired.',
      'Is there room? I can be quite narrow when I concentrate.',
      'You are very kind. I had been waiting for the hotel to change its mind.',
    ],
    farewell: [
      'Here will do. The ground looks fairly level.',
      'Much obliged. If anybody asks, I was at the library.',
      'I shall walk from here. In several directions, I expect.',
      'Thank you, {driver}. You drive nearly as well as I do.',
    ],
    remarks: {
      bump: ['Steady! I am carrying cough mixture.', 'Was that the road, or was it me?', 'Good Lord. I am nearly awake.', 'It is all right, {driver}. I land on my feet about half the time.'],
      speeding: ['The faster we go, the soberer I get. Do slow down.', 'Is somebody after us? It is usually me they want.', 'I have left my stomach by that lamp post, {driver}.', 'Very bracing. I had hoped for something else bracing.'],
      horn: ['I did not touch it!', 'Not so loud. Some of us had an early night, about breakfast time.', 'I thought that was my aunt.', 'Lovely note. A little flat, like the ginger beer.'],
      skid: ['Now you are doing it, and you have not had a drop.', 'I should have told you. The road does that.', 'Lean the other way! No, the other other way.', 'I feel perfectly at home.'],
      near_piper: ['Either somebody is playing the pipes, or it is later than I thought.', 'He has a bag of wind and nobody takes that away from him.', 'Do not stop. He will want to do the slow one.', 'I knew a piper once who could be silent. I bought him a scone.'],
      slow_cruise: [
        'You would not be passing a brown paper parcel, by any chance?',
        'They are good people here. Very good people. It is exhausting.',
        'I am a reformed man. It happens to me most Mondays.',
        'If we should see Miss Upperlip, I am a sack of oats.',
        'Tea, {driver}. They offered me tea. I have not been so insulted since Lent.',
        'I once signed the pledge in pencil. One must think ahead.',
      ],
    },
    surfacing: [
      "Archie surfaces, bowler first. 'Water. Of all the things to be offered.'",
      "Archie wades out and tips a small fish from his pocket. 'I have never seen so much of it in one place.'",
      "Archie holds on to the ladder. 'I should like it noted, {driver}, that this one was not me.'",
    ],
  },
  {
    // A strict Presbyterian of the temperance union, with its white ribbon (H-107).
    id: 'upperlip',
    name: 'Miss Upperlip',
    kind: 'person',
    mapInitial: 'U',
    voiceRole: 'Upperlip',
    figure: { model: 'driver-upperlip-1914', heightM: 1.72, waits: 'waitFolded' },
    street: { x: behindKerb('west', 1.3), z: 84, yaw: Math.PI / 2, label: 'Thames Street, outside the Athenaeum', approach: { x: behindKerb('west', -2.7), z: 90, yaw: Math.PI } },
    drives: { id: 'upperlip', addressed: 'woman', portrait: 'portraits/upperlip.jpg', playable: true, talks: 'upperlip' },
    greeting: [
      'You may take me as far as is necessary. I shall say when.',
      'I accept. I do not wish it to be thought that I am enjoying it.',
      'I have eleven pamphlets with me. You may have two.',
      'I trust that this seat has been wiped.',
    ],
    farewell: [
      'That will do. I make no further remark.',
      'I am obliged to you, {driver}. I shall mention it to the committee, under any other business.',
      'We have arrived. I had allowed for it.',
      'Good day. Sit up straight.',
    ],
    remarks: {
      bump: ['I shall assume that was not on purpose, {driver}.', 'My pamphlets are now out of order.', 'One bears it.', 'There was a hole. You found the middle of it.'],
      speeding: ['There is no hurry that a little planning would not have prevented.', 'I have closed my eyes. It is not a compliment, {driver}.', 'We passed that house before I could disapprove of it.', 'Slower. I should like to arrive with my hat.'],
      horn: ['Once was sufficient.', 'People will think that we are pleased about something.', 'I have a small bell at home. I do not ring it.', 'That was heard. I hope that it was regretted.'],
      skid: ['I did not come out to go sideways.', 'Kindly keep the motor behind its own front wheels.', 'I felt that in my principles.', 'The road goes that way, {driver}. I shall not say it again.'],
      near_piper: ['He begins at nine. I have the times written down.', 'I am told that it is a lament. I can well believe it.', 'He might at least play it indoors.', 'It is a tune. I had hoped to be mistaken.'],
      slow_cruise: [
        'I shall tell you about the drains, {driver}. It is not a short account.',
        'There were four apologies and one resolution. The resolution was postponed.',
        'My umbrella is twenty-two years old. It has been opened when required.',
        'If we should pass Mr Drysdale, you will kindly look at the other side of the street.',
        'I had an egg on Monday. I have not dwelt on it.',
        'This is quite far enough to have gone without a hymn.',
      ],
    },
    surfacing: [
      "Miss Upperlip surfaces, hat level. 'I shall write to the Harbour Board.'",
      "Miss Upperlip climbs the ladder and wrings out one glove. 'It is only water. I have always spoken well of it.'",
      "Miss Upperlip stands on the quay and drips. 'We shall not refer to this again, {driver}.'",
    ],
  },
  dog('bibi', 'Bibi', -57),
  dog('teddy', 'Teddy', -38.8),
  dog('lili', 'Lili', -45),
  dog('satchi', 'Satchi', -49, 210),
  dog('chloe', 'Chloe', -50, 205.8),
];

export function companyRow(id: CompanyId): CompanyRow {
  return COMPANY.find((c) => c.id === id)!;
}

/**
 * Two who are never apart (Gilles, 26 Dec 2026): both in front, both behind, or both on foot, walking the dogs. `ids` is also who
 * walks on the inside of the road and who on the outside.
 */
export const PAIRS: readonly { ids: readonly [CompanyId, CompanyId]; abreastM: number; walk: Walk }[] = [
  { ids: ['amanda', 'gilles'], abreastM: 0.72, walk: { fromX: -70, toX: -26, z: 203.9, speedMps: 0.8, restSec: 7 } },
];
const pairOf = (id: CharacterId) => PAIRS.find((p) => (p.ids as readonly string[]).includes(id));
export function partnerOf(id: CharacterId): CompanyId | null {
  return pairOf(id)?.ids.find((other) => other !== id) ?? null;
}
/** Whom the first picture of the game shows, in the order they are fetched: who drives, Arthur, and who rides beside the driver (U-086). */
export function firstFigures(driver: DriverId): ModelId[] {
  const partner = partnerOf(driver);
  return [driverRow(driver).figure.model, 'driver-arthur-1914', ...(partner ? [driverRow(partner as DriverId).figure.model] : [])];
}
/** Whoever gets in or out when `id` does. */
export function partyOf(id: CompanyId): CompanyId[] {
  const partner = partnerOf(id);
  return partner ? [id, partner] : [id];
}

/** The one dog that may ride in front, and beside whom. Everybody else's dogs, and this one by default, ride behind. */
export const DOG_IN_FRONT: { dog: CompanyId; driver: DriverId } = { dog: 'teddy', driver: 'amanda' };
export const dogMayRideInFront = (driver: CharacterId, boarded: readonly CompanyId[]) =>
  driver === DOG_IN_FRONT.driver && boarded.includes(DOG_IN_FRONT.dog);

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

/** Who is in the vehicle, as far as seats go. */
export interface Party {
  /** Who is playing; at the wheel, except in the lesson. */
  driver: CharacterId;
  /** Arthur has the wheel and the player rides. */
  lesson: boolean;
  fare: Rider | null;
  /** Friends and dogs picked up, in that order. The driver's partner needs no picking up and is not among them. */
  boarded: readonly CompanyId[];
  /** The player would have DOG_IN_FRONT in front. Counts for nothing unless dogMayRideInFront(). */
  dogInFront: boolean;
}

/**
 * The seating rule of every vehicle, as claims for assignSeats():
 *   1. A pair stays together. One drives: the other is beside them. Neither drives: both behind.
 *   2. Dogs ride behind. The exception, DOG_IN_FRONT, puts the driver's partner behind with the other dogs.
 *   3. Anybody else, a fare or a friend, has the seat in front if it is free, or one behind.
 */
export function claims({ driver, lesson, fare, boarded, dogInFront }: Party): Claim[] {
  const partner = partnerOf(driver);
  const dogFirst = dogInFront && !lesson && dogMayRideInFront(driver, boarded);
  const rows = boarded.map(companyRow);
  const paired = rows.filter((r) => partnerOf(r.id));
  const alone = rows.filter((r) => r.kind !== 'dog' && !partnerOf(r.id));
  const person = (id: CharacterId, row: 'front' | 'back'): Claim => ({ id, kind: 'person', rows: [row] });
  return [
    ...(lesson ? [person(driver, 'back')] : []),
    ...(partner ? [person(partner, lesson || dogFirst ? 'back' : 'front')] : []),
    ...paired.map((r) => person(r.id, 'back')),
    ...[...(fare ? [fare] : []), ...alone].map(({ id, kind }): Claim => ({ id, kind, rows: ['front', 'back'] })),
    ...rows.filter((r) => r.kind === 'dog').map(({ id, kind }): Claim => ({ id, kind, rows: [dogFirst && id === DOG_IN_FRONT.dog ? 'front' : 'back'] })),
  ];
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

/** Where a friend or a dog is. The driver's partner is always aboard; in the Race only Baa-bara joins them and the rest stay in the street. */
export function whereabouts(id: CompanyId, driver: CharacterId, boarded: readonly CompanyId[], trialMode: TrialMode): Whereabouts {
  if (id === driver) return 'wheel';
  if (id === partnerOf(driver)) return 'aboard';
  return trialMode !== 'race' && boarded.includes(id) ? 'aboard' : 'street';
}

/** A line as this driver is told it: their name for `{driver}`, and the right word for `{sir}` and its like (address.ts). */
export const say = (line: string, driver: DriverId) => {
  const { drives, called, name } = driverRow(driver);
  return addressed(line.replaceAll('{driver}', called ?? name), drives.addressed);
};

/** The lines of a pool that can be said to this driver: nobody talks about somebody to their face. */
export const sayableTo = (pool: readonly string[], driver: DriverId): readonly string[] => {
  const own = driverRow(driver).name.split(' ').at(-1)!;
  return pool.filter((line) => !line.includes(own));
};
