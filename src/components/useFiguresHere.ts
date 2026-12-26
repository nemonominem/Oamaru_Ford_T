import { useEffect, useMemo, useState } from 'react';
import { bringForward, loadModel } from '../sim/assetModels';
import foliageAtlasUrl from '../assets/foliage/foliage-atlas.webp';
import { thenByDistance } from '../sim/arrivals';
import { firstFigures, type DriverId } from '../sim/roster';

/** Longest wait for a figure, from the moment the start card shows: after that the game starts without it, and it takes its place when it comes. */
const WAIT_MS = 25_000;

/** U-086: whether whoever drives, and Arthur, are here to be seen. Fetches them, and the driver's partner, before every other model. */
export function useFiguresHere(driver: DriverId): { driver: boolean; arthur: boolean } {
  const [here, setHere] = useState<readonly string[]>([]);
  const [late, setLate] = useState(false);
  const [mine, arthurs] = firstFigures(driver);
  // While rendering, not in an effect: the viewport's effect builds the town first and holds everything else up for seconds.
  useMemo(() => {
    const [wheel, arthur, ...beside] = firstFigures(driver);
    bringForward([wheel, arthur, { url: foliageAtlasUrl }, ...beside], thenByDistance(driver));
  }, [driver]);
  useEffect(() => {
    const ids = firstFigures(driver);
    let left = false;
    for (const id of ids.slice(0, 2)) {
      const settled = () => !left && setHere((was) => (was.includes(id) ? was : [...was, id]));
      loadModel(id).then(settled, settled);
    }
    return () => {
      left = true;
    };
  }, [driver]);
  useEffect(() => {
    const t = setTimeout(() => setLate(true), WAIT_MS);
    return () => clearTimeout(t);
  }, []);
  return { driver: late || here.includes(mine), arthur: late || (here.includes(mine) && here.includes(arthurs)) };
}
