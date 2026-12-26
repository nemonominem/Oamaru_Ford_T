// Voice casting for spoken characters (C-099).
//
// Pure module: takes the browser's voice list and returns one voice per character role.
// audio.ts calls castVoices() and adds the per-role pitch/rate; tests call it directly.
//
// Rules, in order (AGENTS.md 3.3, PERSONALITIES.md):
// 1. English voices only when any exist.
// 2. Novelty and legacy robotic synths (macOS Wobble, Zarvox, Eloquence Eddy/Flo/Reed, eSpeak...)
//    are never cast while any other voice exists.
// 3. Period region: when any en-NZ / en-AU / en-GB / en-IE / Scottish voice exists, every role is
//    cast from those voices only. en-US, en-IN, en-ZA and the rest are used only when none exist.
//    A role may share a voice (the caller separates shared voices by pitch and rate) rather than
//    drop to an out-of-region accent.
// 4. Gender: men's roles take male voices, then voices whose gender the name does not reveal;
//    a known female voice only when the pool has no other. Lady and the two boys take female or
//    unknown voices first (a boy is played by a lighter voice pitched up).
// 5. Distinct voices where the pool allows, cast in order of importance: Arthur (mechanic) first,
//    then Captain Pike, Mrs Kensington, Tommy, Constable Finch, the dockworker, gentlemen, newsboys,
//    Amanda and Gilles, then Archie Drysdale and Miss Upperlip last, so that adding them moved nobody else's voice.
//    Each role ranks candidates by its own accent preference (Arthur NZ first, Pike GB first).

export type CastRole =
  | 'mechanic'
  | 'captain'
  | 'lady'
  | 'schoolboy'
  | 'constable'
  | 'dockworker'
  | 'gentleman'
  | 'newsboy'
  | 'amanda'
  | 'gilles'
  | 'archie'
  | 'upperlip';

export interface VoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
}

export type VoiceCast<T extends VoiceLike> = Record<CastRole, T | null>;

export const CAST_ORDER: CastRole[] = [
  'mechanic',
  'captain',
  'lady',
  'schoolboy',
  'constable',
  'dockworker',
  'gentleman',
  'newsboy',
  'amanda',
  'gilles',
  'archie',
  'upperlip',
];

type Region = 'NZ' | 'AU' | 'GB' | 'SC' | 'IE';
type Gender = 'male' | 'female' | 'unknown';

const ROLE_GENDER: Record<CastRole, 'male' | 'light'> = {
  mechanic: 'male',
  captain: 'male',
  constable: 'male',
  dockworker: 'male',
  gentleman: 'male',
  lady: 'light',
  schoolboy: 'light',
  newsboy: 'light',
  amanda: 'light',
  gilles: 'male',
  archie: 'male',
  upperlip: 'light',
};

// First region is the character's own accent (PERSONALITIES.md); the rest follow in order.
const ROLE_REGIONS: Record<CastRole, Region[]> = {
  mechanic: ['NZ', 'AU', 'GB', 'SC', 'IE'],
  captain: ['GB', 'SC', 'NZ', 'IE', 'AU'],
  lady: ['GB', 'NZ', 'AU', 'IE', 'SC'],
  schoolboy: ['NZ', 'AU', 'GB', 'IE', 'SC'],
  constable: ['NZ', 'GB', 'SC', 'AU', 'IE'],
  dockworker: ['NZ', 'AU', 'SC', 'IE', 'GB'],
  gentleman: ['GB', 'NZ', 'SC', 'AU', 'IE'],
  newsboy: ['NZ', 'AU', 'GB', 'IE', 'SC'],
  amanda: ['NZ', 'AU', 'GB', 'IE', 'SC'],
  gilles: ['GB', 'NZ', 'AU', 'IE', 'SC'],
  archie: ['IE', 'NZ', 'AU', 'SC', 'GB'],
  upperlip: ['SC', 'GB', 'NZ', 'IE', 'AU'],
};

/** macOS novelty voices, legacy MacinTalk, Eloquence and other robotic synths. Whole words only. */
export const NOVELTY_VOICE_RX =
  /\b(espeak|festival|albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|fred|good news|hysterical|junior|pipe organ|organ|trinoids|whisper|wobble|zarvox|jester|superstar|eddy|reed|rocko|grandpa|grandma|flo|sandy|shelley|ralph|bruce|agnes|princess|kathy|vicki|compact)\b/i;

const FEMALE_HINT =
  /\b(samantha|karen|kate|serena|tessa|moira|fiona|veena|allison|ava|susan|zira|hazel|libby|sonia|natasha|clara|mia|molly|emma|amy|jenny|aria|joanna|salli|kimberly|female|woman|girl|catherine|stephanie|alice|ellen|melody|nicky|isla|maisie|abbi|bella|hollie|olivia|sienna)\b/i;
const MALE_HINT =
  /\b(daniel|arthur|oliver|gordon|george|ryan|william|james|jamie|david|mark|alex|tom|lee|rishi|guy|christopher|eric|brian|matthew|justin|male|man|rory|thomas|edward|mitchell|andrew|steven|alfie|elliot|ethan|noah|ollie|connor|darren|duncan|liam|aaron|nathan)\b/i;

export function isNoveltyVoice(v: VoiceLike): boolean {
  return NOVELTY_VOICE_RX.test(v.name);
}

/** The period region of a voice, or null for en-US, en-IN, en-ZA and the rest. */
export function voiceRegion(v: VoiceLike): Region | null {
  const lang = v.lang || '';
  if (/scot|gbsct/i.test(lang) || /\bscottish\b/i.test(v.name)) return 'SC';
  if (/^en[-_]NZ\b/i.test(lang)) return 'NZ';
  if (/^en[-_]AU\b/i.test(lang)) return 'AU';
  if (/^en[-_]GB\b/i.test(lang) || /^en[-_]UK\b/i.test(lang)) return 'GB';
  if (/^en[-_]IE\b/i.test(lang)) return 'IE';
  return null;
}

export function isPeriodVoice(v: VoiceLike): boolean {
  return voiceRegion(v) !== null;
}

export function voiceGender(v: VoiceLike): Gender {
  if (FEMALE_HINT.test(v.name)) return 'female';
  if (MALE_HINT.test(v.name)) return 'male';
  return 'unknown';
}

/** Natural, neural and enhanced voices over flat desktop voices; same scale as before C-099. */
function qualityScore(v: VoiceLike): number {
  let score = 0;
  if (/(natural|neural|online)/i.test(v.name)) score += 120;
  if (/(enhanced|premium|siri|google)/i.test(v.name)) score += 85;
  if (/\b(libby|sonia|ryan|aria|jenny|natasha|william|molly|mitchell|daniel|samantha|karen|serena|oliver|kate|tessa|moira|fiona|arthur|george)\b/i.test(v.name)) {
    score += 38;
  }
  if (/\b(desktop|legacy)\b/i.test(v.name)) score -= 45;
  if (v.localService === false) score += 18;
  return score;
}

/** Out-of-region fallback order, used only when no period voice exists at all. */
function fallbackRegionScore(v: VoiceLike): number {
  if (/^en[-_]ZA\b/i.test(v.lang)) return 30;
  if (/^en[-_]US\b/i.test(v.lang)) return 20;
  if (/^en\b/i.test(v.lang)) return 14;
  return 0;
}

function roleScore(role: CastRole, v: VoiceLike): number {
  const region = voiceRegion(v);
  let regionScore: number;
  if (region === null) {
    regionScore = fallbackRegionScore(v);
  } else {
    const rank = ROLE_REGIONS[role].indexOf(region);
    regionScore = 40 + (ROLE_REGIONS[role].length - rank) * 8; // 48..80, always above any fallback
  }
  return regionScore + qualityScore(v);
}

/** The voices casting may use, after the English, novelty and period-region filters. */
export function castingPool<T extends VoiceLike>(voices: T[]): T[] {
  const english = voices.filter((v) => /^en/i.test(v.lang));
  const raw = english.length > 0 ? english : voices;
  const clean = raw.filter((v) => !isNoveltyVoice(v));
  const base = clean.length > 0 ? clean : raw;
  const period = base.filter(isPeriodVoice);
  return period.length > 0 ? period : base;
}

export function castVoices<T extends VoiceLike>(voices: T[]): VoiceCast<T> {
  const pool = castingPool(voices);
  const cast = {} as VoiceCast<T>;
  const used = new Set<string>();

  for (const role of CAST_ORDER) {
    const wanted: Gender[] = ROLE_GENDER[role] === 'male' ? ['male', 'unknown'] : ['female', 'unknown'];
    const byRole = (arr: T[]) => [...arr].sort((a, b) => roleScore(role, b) - roleScore(role, a));
    // Right gender first (own gender before unknown), each tier in this role's accent order.
    const fitting = wanted.flatMap((g) => byRole(pool.filter((v) => voiceGender(v) === g)));
    const candidates = fitting.length > 0 ? fitting : byRole(pool);
    const fresh = candidates.find((v) => !used.has(v.name));
    // When every fitting voice is taken, share the role's best one; the caller splits pitch and rate.
    const pick = fresh ?? candidates[0] ?? null;
    cast[role] = pick;
    if (pick) used.add(pick.name);
  }
  return cast;
}

/** Map a speaker label from the game (e.g. 'Mechanic', 'Constable', 'Gentleman') to a cast role. */
export function castRoleFor(speaker: string): CastRole {
  const norm = speaker.toLowerCase();
  if ((CAST_ORDER as string[]).includes(norm)) return norm as CastRole;
  return 'gentleman';
}
