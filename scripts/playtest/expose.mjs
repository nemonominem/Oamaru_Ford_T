// Playtest only: on the test machine, before the build, hands the running game's scene to the page as window.__pt and
// lets the test hold the live loop (window.__ptHold), so time moves only when the test steps it. Never run on main.
import { readFileSync, writeFileSync } from 'node:fs';
const f = 'src/components/OamaruViewport.tsx';
let s = readFileSync(f, 'utf8');
const put = (find, add) => {
  if (s.split(find).length !== 2) throw new Error(`expose: "${find.slice(0, 60)}" found ${s.split(find).length - 1} times`);
  s = s.replace(find, add);
};
put('const cleanupOamaruQa = installOamaruQa(',
  '(window as any).__pt = { THREE, scene, camera, renderer, modelT, world, traffic, railway, ground: getRenderedGroundHeight, state: () => vehicleStateRef.current, env: () => envRef.current };\n    const cleanupOamaruQa = installOamaruQa(');
put('    const tick = () => {\n      if (disposed) return;\n      const now = performance.now();',
  '    const tick = () => {\n      if (disposed) return;\n      const now = performance.now();\n      if ((window as any).__ptHold) {\n        lastTime = now;\n        frameId = window.setTimeout(tick, 40);\n        return;\n      }');
writeFileSync(f, s);
console.log('exposed');
