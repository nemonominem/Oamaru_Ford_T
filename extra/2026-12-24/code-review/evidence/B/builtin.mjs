const { CASES, drive } = await import('/home/user/review-main/tools/contactTrial/scenes.mjs');
const want = process.argv.slice(2);
for (const c of CASES) {
  if (want.length && !want.some((w) => c.id.includes(w))) continue;
  const r = drive(null, c.scene);
  console.log(c.id.padEnd(32), 'pass', String(c.pass(r)).padEnd(5), 'touch@', r.speedAtTouchMph, '->', r.speedAfterMph, 'mph end', r.end.mph, 'yawDeg', r.end.yawDeg, 'maxYawRate', r.maxYawRate, 'impact', r.impact, 'inside', r.inside, r.insideWhat, 'veh', r.insideVehicle, 'struck', r.struck, 'touches', r.touches, 'endx', r.end.x, 'endz', r.end.z);
}
