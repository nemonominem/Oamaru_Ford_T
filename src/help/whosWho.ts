/**
 * "Who's Who" of the Help (U-081): one entry for every named person and animal of CHARACTER_NAMES, and for the animals the player
 * meets that have no name. Data only; whosWhoMarkdown() turns it into a Help topic, so search and section links work as elsewhere.
 *
 * `record` is the real 1914 behind an entry. It says only what the findings in `sources` (HISTORY.md) say, and never that the
 * character lived. A finding changed there: change the sentence here. tests/whosWho.test.mjs holds names, findings and privacy.
 */
import { CHARACTER_NAMES, nameWords, type CharacterName } from '../sim/characterNames';
import { PASSENGERS, type PassengerId } from '../sim/passengers';
import { COMPANY, companyRow, type CompanyId } from '../sim/roster';

export type Origin = 'invented' | 'today';

export interface OnRecord {
  text: string;
  /** Findings of HISTORY.md. */
  sources: readonly string[];
}

export interface WhosWhoEntry {
  /** A word of their row in CHARACTER_NAMES; left out for an animal without a name. */
  key?: string;
  /** As the page shows it. */
  title: string;
  /**
   * Who they are in a few words, for a player who has never heard of them: under the name on the start card, on the map and in the
   * Journal (briefOf()). True whoever is playing. Everybody in COMPANY has one.
   */
  brief?: string;
  about: string;
  record?: OnRecord;
  /** Where they wait and where they want to go comes from this row of PASSENGERS. */
  passenger?: PassengerId;
  /** Shown only once COMPANY has a row for them: their figure is not in the game before that. */
  needsCast?: true;
}

export interface WhosWhoGroup {
  id: string;
  title: string;
  origin: Origin;
  intro: string;
  record?: OnRecord;
  entries: readonly WhosWhoEntry[];
}

export const WHOS_WHO: readonly WhosWhoGroup[] = [
  {
    id: 'time-travellers',
    title: 'Two Time Travellers',
    origin: 'today',
    intro: 'They always travel together. Choose one as the driver and the other rides along; choose somebody else and both are out walking the dogs, and come with you if you stop for them.',
    entries: [
      { key: 'Gilles', title: 'Gilles', brief: 'Courteous time traveller', about: 'Observant and courteous, with a taste for understatement. Notices the stone, the light and the map while the car goes sideways.' },
      { key: 'Amanda', title: 'Amanda', brief: 'Dry-witted time traveller', about: 'Dry, good-humoured and on the driver’s side. Teases the driving, never the driver, and is happiest at walking pace.' },
    ],
  },
  {
    id: 'other-drivers',
    title: 'Two Who Should Not Meet',
    origin: 'invented',
    intro: 'Both can take the wheel, and each has a word for the other on driving past.',
    entries: [
      {
        key: 'Archie',
        title: 'Archie Drysdale',
        brief: 'Forbidden to drink',
        needsCast: true,
        about: 'Not supposed to drink. Cheerful, never at fault, and able to explain every mistake. The car wanders a little when he drives. He finds the town hardly habitable, but there are ways.',
        record: {
          text: 'A magistrate could put a drinker under a prohibition order, and selling drink to that person then brought a fine. Oamaru had been dry since 1906, yet its court still heard 66 cases of drunkenness in 1913, by one newspaper’s count.',
          sources: ['H-105', 'H-106', 'H-010'],
        },
      },
      {
        key: 'Upperlip',
        title: 'Miss Upperlip',
        brief: 'Strict temperance lady',
        needsCast: true,
        about: 'A strict Presbyterian of the temperance cause: exact, certain, and deadly dull on minutes, mutton and string.',
        record: {
          text: 'The Women’s Christian Temperance Union founded a branch in Oamaru in 1885. Its badge was a white ribbon, worn as a bow over the heart. Whether the branch still met in 1914 is not confirmed.',
          sources: ['H-107'],
        },
      },
    ],
  },
  {
    id: 'dogs',
    title: 'The Dogs',
    origin: 'today',
    intro: 'Guests in 1914. They can be met strolling on the Cape Wanbrow road, bark at the car, never chase it, and come along when you stop for them.',
    record: { text: 'Wandering dogs were part of the street in New Zealand’s colonial towns.', sources: ['H-029'] },
    entries: [
      { key: 'Bibi', title: 'Bibi', brief: 'Slim white poodle cross', needsCast: true, about: 'The slim white one with the curls. Loves running after a ball.' },
      { key: 'Teddy', title: 'Teddy', brief: 'White poodle cross', needsCast: true, about: 'The other big white one, with the rounder face. Loves running after a ball, and may have the front seat when Amanda drives.' },
      { key: 'Lili', title: 'Lili', brief: 'Small, long coat, curled tail', needsCast: true, about: 'Small, with a long coat and a curled tail. The third of the ball runners.' },
      { key: 'Satchi', title: 'Satchi', brief: 'Small, tan, ears up', needsCast: true, about: 'Small and tan, ears up. Tends to do her own thing.' },
      { key: 'Chloe', title: 'Chloe', brief: 'Small, tan head, grey back', needsCast: true, about: 'Small, with a tan head and a grey back. Very old and half deaf, so a bit oblivious at times.' },
    ],
  },
  {
    id: 'passengers',
    title: 'Passengers',
    origin: 'invented',
    intro: 'Five who wait at the kerb in Free drive. Stop beside them and they climb in.',
    entries: [
      {
        key: 'Arthur',
        title: 'Arthur “Spanner” O’Malley',
        passenger: 'mechanic',
        about: 'The mechanic who teaches you the Ford. Patient, practical, and a warm gossip about everybody else on this page.',
        record: {
          text: 'Garages were a new trade. A Borough report of June 1914 names Dewar’s Garage, and Walter Searle of Oamaru already had cars for hire in 1912. His overalls are those of a garage man in a New Zealand photograph of about 1915.',
          sources: ['H-064', 'H-093', 'H-102'],
        },
      },
      {
        key: 'Baa-bara',
        title: 'Baa-bara',
        passenger: 'sheep',
        about: 'A prize Merino ewe, deadpan and strangely cultured. Speaks in bleats, with subtitles, and is the only passenger who will ride in the Race.',
        record: {
          text: 'North Otago had exported wool and grain since the 1860s. The North Otago A&P Show, its 52nd, opened on 19 November 1914 in a cold wind.',
          sources: ['H-058', 'H-069'],
        },
      },
      {
        key: 'Kensington',
        title: 'Mrs. Clara Kensington',
        passenger: 'lady',
        about: 'Crisp propriety, a brisk gossip’s curiosity, and a Sunday hat to defend against the bumps.',
        record: {
          text: 'The Opera House of 1907 had its own electric light while the streets were still lit by gas. In 1914 it showed moving pictures for sixpence and a shilling.',
          sources: ['H-033', 'H-009', 'H-069'],
        },
      },
      {
        key: 'Tommy',
        title: 'Master Tommy Pritchard',
        passenger: 'schoolboy',
        about: 'A truant with a passion for steam engines, brass horns and going faster.',
        record: {
          text: 'On 17 August 1914 the pupils of the Middle School lined the Severn Street railway crossing to cheer their teacher, Lieutenant Cowan, as the troop train left for camp.',
          sources: ['H-043'],
        },
      },
      {
        key: 'Pike',
        title: 'Captain Alistair “Barnacle” Pike',
        passenger: 'captain',
        about: 'A retired harbour master who will not learn motoring words. The radiator is a boiler, the wheel a helm, and a puddle is chop.',
        record: {
          text: 'Press portraits show how such men dressed: a soft peaked cap, a double-breasted jacket with metal buttons, a white collar. One of them, at Onehunga in 1909, had the full white beard. No portrait of Oamaru’s own has been found.',
          sources: ['H-099'],
        },
      },
    ],
  },
  {
    id: 'town',
    title: 'About Town',
    origin: 'invented',
    intro: 'People you pass, or hope to.',
    entries: [
      {
        key: 'Angus',
        title: 'Angus MacLeod, the Piper',
        about: 'Sure that the wharf road needs music at all hours. Marches with great dignity until a car comes too close.',
        record: {
          text: 'Oamaru’s pipe band first met on 24 October 1901, marched up and down Thames Street on New Year’s Eve 1910, and came third in the contest at the Auckland Exhibition in January 1914.',
          sources: ['H-101', 'H-026', 'H-100'],
        },
      },
      {
        key: 'Finch',
        title: 'Constable Finch',
        about: 'Upright and drily sarcastic, with a pocket watch in Thames Street North. Regards haste as a moral failing.',
        record: {
          text: 'In February 1912 the Borough Council turned down a speed limit in miles per hour and preferred to let the Magistrate judge. Offenders were charged with “furious driving”.',
          sources: ['H-022'],
        },
      },
      {
        key: 'Jock',
        title: 'Jock McAllister',
        about: 'Drives the brewery’s dray, and blames motorists for his horse’s nerves and his loose casks.',
        record: {
          text: 'The North Otago Brewery, founded in 1876, was still at work in 1914 in a town that had been dry since 1906. It closed in 1915.',
          sources: ['H-011', 'H-010'],
        },
      },
      { key: 'Hargreaves', title: 'Dr. Hargreaves', about: 'Only ever sent for, usually on the piper’s account. Never seen.' },
    ],
  },
  {
    id: 'race-entrants',
    title: 'Race Entrants',
    origin: 'invented',
    intro: 'The Oamaru Motor Carnival and everybody in it are the game’s own fancy.',
    record: {
      text: 'Racing on public streets was against the law. Real contests were reliability trials between towns, speed events on beaches and timed hill climbs; Oamaru had a motor hill climb in 1907.',
      sources: ['H-021', 'H-022', 'H-023'],
    },
    entries: [
      {
        key: 'Finlayson',
        title: 'Mr. Finlayson',
        about: 'A gentleman in tweeds and a furious sprinter on an upright bicycle.',
        record: { text: 'Two cycle shops advertised in Thames Street in 1914: M’Kenzie’s and Brown’s Leader Cycle Works.', sources: ['H-062'] },
      },
      { key: 'Alfie', title: 'Alfie the Apprentice', about: 'A delivery lad in a flat cap. Has raced this street every day, with parcels.' },
      {
        key: 'Barnaby',
        title: 'Barnaby the Bay Horse',
        about: 'No cart behind him for once, but a farmer on top, and neither of them is saying whoa.',
        record: { text: 'A race for draught horses, “to be ridden by farmers”, was proposed for a New Year’s Day fete at Dunsandel, Canterbury, in November 1915.', sources: ['H-108'] },
      },
      { key: 'Shep', title: 'Shep the Farm Collie', about: 'Treats the whole field as a flock that has got away.' },
      { title: 'The Prize Ewe', about: 'Runs with great stubbornness. No relation of Baa-bara’s that either will admit.' },
      { title: 'The Sumpter Wharf Goose', about: 'Neck out, wings out, afraid of nothing.' },
      { title: 'The Harbour Street Cat', about: 'Low, quick, and not in it for the prize.' },
    ],
  },
  {
    id: 'other-animals',
    title: 'Other Animals',
    origin: 'invented',
    intro: 'Not everybody here can be picked up.',
    entries: [
      {
        title: 'The Kiwi',
        about: 'Comes out near the road after dark and hops aside at the last moment. Aim at it and the whole town will hold it against you.',
        record: { text: 'Nothing. No source for kiwi beside the roads of Oamaru in 1914 has been found; this one is a liberty of the game.', sources: [] },
      },
      {
        title: 'The Cart Horses',
        about: 'They pull the milk, the bread, the coal and the brewery’s casks, and dislike horns.',
        record: { text: 'Main-street traffic was still mostly horse-drawn. In Dunedin the dust of the streets was largely dried manure.', sources: ['H-041', 'H-036'] },
      },
      { key: 'Nigel', title: 'Cousin Nigel', about: 'Never seen. By Baa-bara’s account, a relative who sounds like bagpipes when in trouble.' },
    ],
  },
];

const inCast = (row: CharacterName) => COMPANY.some(({ name }) => nameWords(row).some((word) => name.split(' ').includes(word)));

/** The row of CHARACTER_NAMES an entry belongs to. */
export const rowOf = (entry: WhosWhoEntry) => CHARACTER_NAMES.find((row) => entry.key !== undefined && nameWords(row).includes(entry.key));

export const isShown = (entry: WhosWhoEntry): boolean => {
  const row = rowOf(entry);
  return !entry.needsCast || (!!row && inCast(row));
};

const ENTRIES = WHOS_WHO.flatMap(({ entries }) => entries);
/** Who somebody of the cast is, in a few words. */
export function briefOf(id: CompanyId): string {
  const words = companyRow(id).name.split(' ');
  return ENTRIES.find(({ key }) => key !== undefined && words.includes(key))?.brief ?? '';
}

const ORIGIN_NOTE: Record<Origin, string> = { invented: 'Invented for the game.', today: 'From today, not from 1914.' };
const onRecord = ({ text }: OnRecord) => `*On record:* ${text}`;

function entryMarkdown(entry: WhosWhoEntry): string[] {
  const ride = PASSENGERS.find(({ id }) => id === entry.passenger);
  const about = ride ? `${entry.about} Waits at ${ride.pickupLabel}, bound for ${ride.dropoffLabel}.` : entry.about;
  return [`### ${entry.title}`, about, ...(entry.record ? [onRecord(entry.record)] : [])];
}

export function whosWhoMarkdown(): string {
  const groups = WHOS_WHO.map((group) => ({ ...group, entries: group.entries.filter(isShown) })).filter(({ entries }) => entries.length);
  return [
    '# Who’s Who {#overview}',
    'The people and animals of the game. Each section says whether they are invented. Lines marked *On record* are the real 1914 behind them, from newspapers, photographs and heritage lists.',
    ...groups.flatMap((group) => [
      `## ${group.title} {#${group.id}}`,
      `**${ORIGIN_NOTE[group.origin]}** ${group.intro}`,
      ...(group.record ? [onRecord(group.record)] : []),
      ...group.entries.flatMap(entryMarkdown),
    ]),
  ].join('\n\n');
}
