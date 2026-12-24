# playtest only: one drawing variant per job, applied to the source before the build
H='s/fromM: 100, outlineErrorM: 0.016/fromM: 100, outlineErrorM: '
P='s/outlineErrorM: 0.028, hiddenRadiusM: 0.05/'
case $1 in
 horse008) sed -i "${H}0.008/" src/sim/render/drawBudget.ts;;
 horse012) sed -i "${H}0.0115/" src/sim/render/drawBudget.ts;;
 people020) sed -i "${P}outlineErrorM: 0.02, hiddenRadiusM: 0.036/" src/sim/people/streetPerson.ts;;
 carts) sed -i 's/i === 0 ? near : track(geometryOf(make(DRAW_RULES.tiers\[i - 1\])))/near/' src/sim/cartBodies.ts;;
 both) sed -i "${H}0.0115/" src/sim/render/drawBudget.ts; sed -i "${P}outlineErrorM: 0.022, hiddenRadiusM: 0.04/" src/sim/people/streetPerson.ts;;
 all) sed -i "${H}0.008/" src/sim/render/drawBudget.ts; sed -i "${P}outlineErrorM: 0.02, hiddenRadiusM: 0.036/" src/sim/people/streetPerson.ts; sed -i 's/i === 0 ? near : track(geometryOf(make(DRAW_RULES.tiers\[i - 1\])))/near/' src/sim/cartBodies.ts;;
esac
git diff --stat -- src
