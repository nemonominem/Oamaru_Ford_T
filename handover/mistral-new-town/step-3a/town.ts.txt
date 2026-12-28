/**
 * Which town the game shows, decided once at the start: the one it has now, or the true layout of 1911 that is being built beside it
 * (plans/town-layout/PLAN.md). In the browser `?town=1911`; for tests and tools the environment variable OAMARU_TOWN=1911.
 */
export type TownLayout = 'now' | '1911';

export function townFrom(search: string, env: string | undefined): TownLayout {
  return new URLSearchParams(search).get('town') === '1911' || env === '1911' ? '1911' : 'now';
}

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.OAMARU_TOWN;
export const TOWN: TownLayout = townFrom(typeof window === 'undefined' ? '' : window.location?.search ?? '', env);
