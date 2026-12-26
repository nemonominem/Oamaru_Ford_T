// Builds the men who sit (makeSeated.ts): spec -> a driver's body at the wheel + heads of street men -> public/models/<id>.glb + manifest entry.
//
//   npx tsx tools/assets/seatedBodies/build.mjs                    every spec with "builder": "seated_body"
//
// Node and the game's own code; Python with Pillow unpacks the driver's picture. The file is like those of ../streetBodies/build.mjs, with one
// mesh "body" and one "head-<name>" for each head.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildAll, readSource } from '../streetBodies/build.mjs';
import { headOf, seatedBody } from './makeSeated.ts';
import { takeFigure } from './takeFigure.mjs';

const ROOT = new URL('../../../', import.meta.url).pathname;

export async function seatedFrom({ source, seatedBody: plan }) {
  const body = seatedBody(await takeFigure(ROOT + source[0].path), plan);
  const heads = Object.entries(plan.heads).map(([name, head]) => {
    const street = JSON.parse(readFileSync(`${ROOT}tools/assets/specs/${head.from}.json`, 'utf8'));
    return [`head-${name}`, headOf(readSource(ROOT + street.source.path), street.streetBody, head, body.rest)];
  });
  return [['body', body], ...heads];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await buildAll('seated_body', 'tools/assets/seatedBodies/build.mjs', seatedFrom);
}
