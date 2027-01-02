// Every measured front of the town, by the building it belongs to (C-196, C-211): plain data, no three.js.
// What a front is written with: fronts/kit.ts. The fronts: fronts/harbourBoard.ts, fronts/harbourStreet.ts, fronts/tyneStreet.ts.
import { ELEVATOR } from './fronts/elevator';
import { HARBOUR_STREET } from './fronts/harbourStreet';
import { STAR_AND_GARTER } from './fronts/starAndGarter';
import { BANK_OF_NEW_ZEALAND, BANK_ROW, BANK_STRONG_ROOM } from './fronts/bankOfNewZealand';
import { THAMES_STREET } from './fronts/thamesStreet';
import { TYNE_STREET } from './fronts/tyneStreet';
import { opening,  type MeasuredFront } from './fronts/kit';

export type { Box, Breaks, FrontPart, MeasuredFront, Motif, OpeningPart, OrnamentShape, ProfileName, Runs, StonePart } from './fronts/kit';

export const MEASURED: Readonly<Record<string, MeasuredFront>> = { ...HARBOUR_STREET, ...TYNE_STREET, ...THAMES_STREET, elevator: ELEVATOR, 'star-garter': STAR_AND_GARTER, 'bank-nz': BANK_OF_NEW_ZEALAND, 'bank-nz-wing': BANK_STRONG_ROOM, 'bank-nz-row': BANK_ROW };

/** Back walls that stand and were measured: openings only. */
export const MEASURED_BACKS: Readonly<Record<string, Pick<MeasuredFront, 'record' | 'parts'>>> = {
  'oamaru-mail': { record: 'oamaru-mail-back', parts: { 'cart door': opening('arched cart door', 0, 0.41, 0, 0.63, 0.36, 0.11), window: opening('tall sash', 0, 0.716, 0.07, 0.786, 0.22), door: opening('narrow doorway', 0, 0.867, 0, 0.94, 0.218) } },
};
