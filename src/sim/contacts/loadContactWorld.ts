/**
 * C-098: which contact engine this page uses. `?contacts=rapier` asks for the trial; anything else, or nothing, keeps
 * today's rules and downloads nothing extra (the Rapier side is its own chunk).
 */
import type { ContactEngineId, ContactWorld } from './contactWorld';

export function contactEngineFromUrl(search: string): ContactEngineId {
  return new URLSearchParams(search).get('contacts') === 'rapier' ? 'rapier' : 'builtin';
}

export async function loadContactWorld(engine: ContactEngineId): Promise<ContactWorld | null> {
  if (engine === 'builtin') return null;
  const { loadRapier, createRapierWorld } = await import('./rapierWorld');
  await loadRapier();
  return createRapierWorld();
}
