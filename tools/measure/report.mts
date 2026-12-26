// The register of measures against the game as it is now (C-203): npx tsx tools/measure/report.mts
// With --json: the same as one JSON object, every thing with its sizes, for the project's dashboard.
// Worst first: how far off a size is, times how near the player gets to the thing.
import { compare, compareBuildings, registerAsRead } from './compare.mjs';

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(await registerAsRead(), null, 1));
  process.exit(0);
}
const rows = [...(await compare()), ...(await compareBuildings())];
const say = (r: (typeof rows)[number]) =>
  `${r.wrong ? (r.licence ? 'licence' : 'WRONG  ') : 'right  '} ${(r.off * 100).toFixed(0).padStart(5)} %  ${r.name}: ${r.what}, real ${r.real}${r.margin ? ` +- ${r.margin}` : ''}, game ${+r.game.toFixed(3)}${r.owner ? `  [${r.owner}]` : ''}`;
console.log(rows.sort((a, b) => b.rank - a.rank).map(say).join('\n'));
const count = (f: (r: (typeof rows)[number]) => unknown) => rows.filter(f).length;
console.log(`\n${rows.length} sizes: ${count((r) => !r.wrong)} right, ${count((r) => r.wrong && !r.licence)} wrong, ${count((r) => r.wrong && r.licence)} meant to differ`);
