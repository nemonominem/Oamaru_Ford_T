const R = await import('/home/user/review-main/src/sim/railway.ts');
const c = [{ id: 'thames', x: -104, z: R.MAIN_LINE_Z, halfWidth: 12, s: 0, closed: true, trainHere: true }];
console.log('dray centre 3 m before, nose 3.4 (nose 0.4 m past the middle):', R.crossingHoldSpeed(c, -101, -107, 1, 0, 3.4));
console.log('car centre 2.5 m before, nose 2.0 (nose 0.5 m short of the middle):', R.crossingHoldSpeed(c, -101, -106.5, 1, 0, 2));
console.log('car centre 1.9 m before:', R.crossingHoldSpeed(c, -101, -105.9, 1, 0, 2));
// trainHere lead time to the near edge of the carriageway
const rw = R.createRailway(); rw.runForQa('goods-pm', 60); let tHere = null, tEdge = null, tMid = null, tClosed = 0;
for (let i = 0; i < 60 * 120; i++) { rw.step(1 / 120, { hour: 12, weekday: 'Sunday', car: { x: 0, z: 100 } }); const t = i / 120; const cr = rw.crossings[0]; const v = rw.vehicles()[0]; if (!v) break; if (cr.trainHere && tHere === null) tHere = t; const frontX = v.x - v.box.front; if (frontX < -96.5 && tEdge === null) tEdge = t; if (frontX < -104 && tMid === null) tMid = t; if (cr.closed) tClosed += 1 / 120; }
console.log('trainHere at', tHere.toFixed(2), 'front at east kerb', tEdge.toFixed(2), 'front at middle', tMid.toFixed(2), 'closed for', tClosed.toFixed(1));
// keeper line repeat
const lines = { hold: 7, ran: 6 }; 
// hour change mid-run does not remove train; Sunday switch
const r2 = R.createRailway(); let had = false, lost = false; for (let i = 0; i < 200 * 120; i++) { r2.step(1/120, { hour: 14, weekday: i < 180 * 120 ? 'Saturday' : 'Sunday', car: { x: 0, z: 100 } }); if (r2.train()) had = true; if (had && i > 180*120 && i < 181*120 && !r2.train()) lost = true; }
console.log('train survives switch to Sunday while on line:', had && !lost, 'train at 181 s:', !!r2.train());
