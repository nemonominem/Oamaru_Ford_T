const S = '/home/user/review-main/src/sim/';
const { createFixedTicker, SIM_TICK_SEC } = await import(S + 'fixedTicker.ts');
const { resolveTrafficContacts } = await import(S + 'trafficContacts.ts');
console.log('loaded', SIM_TICK_SEC, typeof resolveTrafficContacts);
