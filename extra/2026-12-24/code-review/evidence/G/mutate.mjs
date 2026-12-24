import fs from 'node:fs';
import { execSync } from 'node:child_process';
const ROOT = '/home/user/review-scratch/G/copy';
const ORIG = '/home/user/review-evening';
const muts = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const run = (file) => {
  try {
    const out = execSync(`cd ${ROOT} && timeout 300 /root/.bun/bin/bun test ${file} 2>&1`, { encoding: 'utf8' });
    return out;
  } catch (e) { return (e.stdout || '') + (e.stderr || ''); }
};
const summary = (out) => {
  const fails = [...out.matchAll(/^\(fail\) (.*?)( \[[\d.]+ms\])?$/gm)].map((m) => m[1].slice(0, 70));
  return fails;
};
for (const m of muts) {
  const path = `${ROOT}/${m.file}`;
  const orig = fs.readFileSync(`${ORIG}/${m.file}`, 'utf8');
  if (!orig.includes(m.find)) { console.log(`!! ${m.name}: pattern not found`); continue; }
  fs.writeFileSync(path, orig.replace(m.find, m.replace));
  const res = [];
  for (const t of m.tests) res.push(...summary(run(t)));
  fs.writeFileSync(path, orig);
  const real = res.filter((f) => !f.startsWith('C-097 the traffic gives the sound'));
  console.log(`${real.length ? 'CAUGHT ' : 'SURVIVED'} ${m.name}${real.length ? ' -> ' + real.join(' | ') : ''}`);
}
