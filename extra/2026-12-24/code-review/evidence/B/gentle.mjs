const { drive, COAST } = await import('/home/user/review-main/tools/contactTrial/scenes.mjs');
const S = Math.PI;
for (const mph of [0.8, 1.0, 1.3, 1.6, 1.9, 2.2]) {
  // square on to the Harbour St north facade (z = -11), nose 0.3 m short of it, coasting in High with a little hand throttle to hold speed
  const r = drive(null, { at: { x: -60, z: -11 + 1.74 + 0.3, yaw: S, mph }, controls: { ...COAST, handThrottle: 0.25 }, secs: 2 });
  console.log('builtin facade', mph, 'mph: touch@', r.speedAtTouchMph, 'impact', r.impact, 'firstTouch', r.firstTouchS);
}
