// How the town speaks to whoever is playing. The player can be anybody of the cast (roster.ts), so no line may take them for a man:
// a word that depends on it is written in braces, as in 'Ease off, {sir}!', and say() in roster.ts puts the right one in, together
// with the driver's name. A new word of address is a row here. Held by tests/roster.test.mjs.
export type Addressed = 'man' | 'woman';

export const ADDRESS = {
  sir: { man: 'sir', woman: 'madam' },
  man: { man: 'man', woman: 'madam' },
  mister: { man: 'mister', woman: 'miss' },
  lad: { man: 'lad', woman: 'lass' },
  'young man': { man: 'young man', woman: 'young woman' },
} as const satisfies Record<string, Record<Addressed, string>>;

export const addressed = (line: string, as: Addressed): string =>
  line.replace(/\{([a-z ]+)\}/g, (token, word: string) => (Object.hasOwn(ADDRESS, word) ? ADDRESS[word as keyof typeof ADDRESS][as] : token));
