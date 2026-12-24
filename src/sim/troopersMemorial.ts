/**
 * C-065: where the South African War (Troopers') Memorial stands and how big it is. One source for the drawn model
 * (troopersMemorialModel.ts), the solid block (terrain.ts) and the way the traffic goes round it (roadIslands.ts).
 *
 * Sourced (HISTORY.md H-038): unveiled 2 February 1905; until 2008 it stood where Thames, Severn and Coquet Streets
 * met, at the north end of the business street, facing south; 12 m high; bluestone base, granite and marble above; a
 * recumbent marble lion with a fountain basin at the foot and "Trooper Jack" with a rifle on top.
 * Estimated: every size but the 12 m, measured off photographs of 1986 and 2008.
 * Licence: the game has no Coquet Street and its Severn Street runs beside Thames Street, so the memorial stands at the
 * north end of Thames Street, just short of the corner where the road round to Severn Street begins. The carriageway
 * here is 15 m wide and the foot of the real one takes about 6.4 m, so the whole is drawn at three quarters of its size:
 * 5 m of road stay open on each side.
 *
 * World axes: east is +x, north is -z. Pure data: no three.js, no DOM.
 */
export const MEMORIAL_SCALE = 0.75;
/** Width of the lowest step, real metres (estimate). */
const FOOT_M = 6.4;

export const TROOPERS_MEMORIAL = {
  id: 'troopers-memorial',
  x: -104,
  z: -134,
  /** Half the width of the lowest step as drawn: the solid part. */
  half: (FOOT_M / 2) * MEMORIAL_SCALE,
  /** Real height; drawn at MEMORIAL_SCALE. */
  heightM: 12,
} as const;
