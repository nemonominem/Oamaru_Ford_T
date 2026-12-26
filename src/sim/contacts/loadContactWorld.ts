/**
 * C-098: which contact engine this page uses. Rapier, unless the address says `?contacts=builtin`: the hand-written rules
 * stay as the way back, and as what the car drives on until Rapier (its own 834 KB chunk) has arrived or if it never does.
 */
import { firstModelsSettled } from '../assetModels';
import type { ContactEngineId, ContactWorld } from './contactWorld';

export function contactEngineFromUrl(search: string): ContactEngineId {
  return new URLSearchParams(search).get('contacts') === 'builtin' ? 'builtin' : 'rapier';
}

export async function loadContactWorld(engine: ContactEngineId): Promise<ContactWorld | null> {
  if (engine === 'builtin') return null;
  await firstModelsSettled(); // on a phone's link its 811 KB would double the wait for the people in the car (U-086)
  const { loadRapier, createRapierWorld } = await import('./rapierWorld');
  await loadRapier();
  return createRapierWorld();
}
