import * as fs from 'fs';
const src = fs.readFileSync('/home/user/review-scratch/G/copy/src/sim/streetVoices.ts', 'utf8')
  .replace(/^const (CASUAL_DISCUSSIONS|RACE_SPECTATOR_CHEERS|RACE_CONSTABLE_LINES|SCOLDING_LINES|CROSSING_KEEPER_LINES)/gm, 'export const $1');
fs.writeFileSync('/home/user/review-scratch/G/copy/src/sim/streetVoices_x.ts', src);
const m: any = await import('/home/user/review-scratch/G/copy/src/sim/streetVoices_x.ts');
const dup = (a: string[]) => a.length - new Set(a).size;
for (const k of ['CASUAL_DISCUSSIONS','RACE_SPECTATOR_CHEERS','RACE_CONSTABLE_LINES']) console.log(k, m[k].length, 'dups', dup(m[k].map((e: any) => e.text)));
for (const [k, v] of Object.entries(m.SCOLDING_LINES) as any) console.log('scold', k, v.length, 'dups', dup(v.map((e: any) => e.text)));
for (const [k, v] of Object.entries(m.CROSSING_KEEPER_LINES) as any) console.log('keeper', k, v.length, 'dups', dup(v));
// cross-pool duplicates among scold pools + race constable
const all = new Map<string, string[]>();
const add = (k: string, t: string) => all.set(t, [...(all.get(t) ?? []), k]);
for (const [k, v] of Object.entries(m.SCOLDING_LINES) as any) v.forEach((e: any) => add('scold:' + k, e.text));
m.RACE_CONSTABLE_LINES.forEach((e: any) => add('raceConstable', e.text));
m.CASUAL_DISCUSSIONS.forEach((e: any) => add('casual', e.text));
m.RACE_SPECTATOR_CHEERS.forEach((e: any) => add('cheer', e.text));
for (const [t, ks] of all) if (new Set(ks).size > 1) console.log('SHARED', ks, t.slice(0, 60));
