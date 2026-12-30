/**
 * Evidence-boundary fields; these never become game-world offsets or corrections.
 * @param {number | null} [dem2021Nzvd2016=null]
 * @returns {{ dem2021Nzvd2016: number | null, accepted1914RelativeToCorner: null }}
 */
export function evidenceFields(dem2021Nzvd2016 = null) {
  if (dem2021Nzvd2016 !== null && !Number.isFinite(dem2021Nzvd2016)) {
    throw new TypeError('dem2021Nzvd2016 must be finite or null');
  }
  return {
    dem2021Nzvd2016,
    accepted1914RelativeToCorner: null,
  };
}
