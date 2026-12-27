/**
 * Every named person and animal of the game, one row each, so that no two of them share a name (U-080, Gilles, 26 Dec 2026).
 * First name, surname and nickname all count, across people and animals, and also against the real people of `REAL_NAMES`.
 * A new character gets a row here first; tests/characterNames.test.mjs fails on a shared name and on a name used in the game
 * without a row.
 */
import { MEMORIAL_INSCRIPTION } from './troopersMemorial';

export interface CharacterName {
  /** What they are called, by the words a player can read or hear. */
  given?: string;
  surname?: string;
  nickname?: string;
  /** Who it is, for whoever looks for a free name. */
  who: string;
}

export const CHARACTER_NAMES: readonly CharacterName[] = [
  // Those who drive or come along.
  { given: 'Gilles', who: 'driver' },
  { given: 'Amanda', who: 'driver' },
  { given: 'Archie', surname: 'Drysdale', who: 'driver under a prohibition order' },
  { surname: 'Upperlip', who: 'driver, of the temperance union' },
  { given: 'Arthur', surname: "O'Malley", nickname: 'Spanner', who: 'mechanic and teacher' },
  { given: 'Clara', surname: 'Kensington', who: 'passenger' },
  { given: 'Tommy', surname: 'Pritchard', who: 'schoolboy, passenger' },
  { given: 'Alistair', surname: 'Pike', nickname: 'Barnacle', who: 'retired skipper, passenger' },
  { given: 'Baa-bara', who: 'the ewe, passenger' },
  // The town.
  { given: 'Angus', surname: 'MacLeod', who: 'bagpiper' },
  { surname: 'Finch', who: 'constable' },
  { given: 'Jock', surname: 'McAllister', who: 'driver of the brewery dray' },
  { surname: 'Finlayson', who: 'cyclist in the Race' },
  { given: 'Alfie', who: 'apprentice, cyclist in the Race' },
  { surname: 'Hargreaves', who: 'doctor, only spoken of' },
  // Animals.
  { given: 'Bibi', who: 'dog' },
  { given: 'Teddy', who: 'dog' },
  { given: 'Lili', who: 'dog' },
  { given: 'Satchi', who: 'dog' },
  { given: 'Chloe', who: 'dog' },
  { given: 'Shep', who: 'farm collie in the Race' },
  { given: 'Barnaby', who: 'bay horse in the Race' },
  { given: 'Nigel', who: "Baa-bara's cousin, only spoken of" },
];

/** Real people and firms the game names from the record (HISTORY.md), and the Ford's own nickname. No invented character takes one. */
export const REAL_NAMES: readonly string[] = [
  'Henry', 'Ford', 'Thomas', 'Forrester', 'Lawson', 'Carlo', 'Bergamini', 'Reid', 'David', 'Mickle', 'Jack', 'Plunket',
  'Hood', "M'Diarmid", 'Thorne', 'Marshall', 'Perks', 'Dimick', 'Simpson', "M'Kenzie", 'Maude', 'Flett', 'Neill',
  'Connell', 'Clowes', 'Dalgety', 'Rattray', 'Lizzie', 'Walter', 'Searle', 'Dewar', 'Cowan', 'Brown',
  'Newton', 'Borton',
  // Who stood in Thames Street in 1911 (townPlan.ts, H-163). J. Q. Finch is left out: the constable has his name (plans/town-layout/PLAN.md).
  'Sewell', 'Todd', 'Hodge', 'Jones', 'Mitchell', 'McDonald', 'Headland', 'Bulleid', 'Milligan', 'Hamilton', 'Slater', 'Henderson', 'Kennedy', 'Grave', 'Robins',
  'Procter', 'Oakden', 'Lane', 'Gillies', 'Renwick', 'Cagney', 'Rodman', 'Brownlee', 'Skinner', 'Mackay',
  // The dead of the South African War, as they stand on the Troopers' Memorial.
  ...new Set(MEMORIAL_INSCRIPTION.names.map(([, name]) => name.split(' ').pop()!)),
];

export const nameWords = (row: CharacterName): string[] =>
  [row.given, row.surname, row.nickname].filter((word): word is string => !!word);
