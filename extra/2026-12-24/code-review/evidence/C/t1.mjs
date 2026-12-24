const R = await import('/home/user/review-main/src/sim/railway.ts');
console.log('len', R.MAIN_LINE.length, R.MAIN_LINE.starts);
const rw = R.createRailway();
console.log(rw.crossings);
