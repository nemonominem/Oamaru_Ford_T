// What Gilles and Amanda call to the dogs in the ball game (U-084). The words only: edit them here. When each is called is dogPlay.ts,
// and OamaruViewport.tsx speaks them. Every one can come again and again, so each is a pool (linePools.ts, TOUCHES.md "Varied lines").
import { variedLine } from './linePools';

export type DogCall = 'sit' | 'fetch' | 'teddyDropIt' | 'teddyKeepsIt' | 'bibiDropIt' | 'swiped' | 'liliHasIt';

export const DOG_CALLS: Readonly<Record<DogCall, readonly string[]>> = {
  sit: ['Sit! And wait!', 'Sit. And wait for it.', 'Teddy, Bibi, sit! Now wait.', 'Sit and wait! Bibi, I can see you.', 'Sit down, the pair of you. And wait.', 'Wait! Sit first.'],
  /** Also called when nothing is thrown. */
  fetch: ['Fetch!', 'Off you go!', 'Go on, after it!', 'There it goes!', 'Run!'],
  teddyDropIt: ['Teddy, drop it!', 'Drop it, Teddy.', 'Teddy. Drop it.', 'Drop it! Teddy!', 'Teddy, we are all waiting. Drop it.', 'He hears perfectly well. Teddy, drop it!', 'Teddy, you are destroying that ball. Drop it!'],
  /** While he lies there and chews the ball. The first and the last but one are Gilles's own words; none of them tells him to drop it, or it would be a call (teddyDropIt). */
  teddyKeepsIt: [
    "Teddy, you need to share! That's not playing with the ball.",
    'You are meant to bring it, Teddy, not eat it.',
    'Teddy, there are three of you and one ball.',
    'That is not how it works, Teddy. You are supposed to share!',
    'Teddy, the others would like a turn.',
  ],
  bibiDropIt: ['Bibi, drop it for Lili.', 'For Lili, Bibi. Drop it.', 'Bibi, let Lili have it.', 'Drop it, Bibi. Lili is waiting.'],
  swiped: ['Teddy! That was for Lili!', 'Teddy, you thief!', 'Not you, Teddy!', 'And there goes Teddy with it.'],
  liliHasIt: ['Well done, Lili.', 'Clever Lili.', 'Lili has it. Quite right too.', 'Good girl, Lili.'],
};

export const DOG_CALLERS = ['gilles', 'amanda'] as const;

/** The `n`th call of the afternoon: the two take turns, so a dog that does not listen hears it from both. */
export function dogCall(call: DogCall, n: number): { who: (typeof DOG_CALLERS)[number]; text: string } {
  const pool = DOG_CALLS[call];
  return { who: DOG_CALLERS[n % DOG_CALLERS.length], text: variedLine(`dogs:${call}`, (c) => pool[c % pool.length], n) };
}
