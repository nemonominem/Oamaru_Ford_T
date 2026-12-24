/**
 * C-065: where the South African War (Troopers') Memorial stands and how big it is. One source for the drawn model
 * (troopersMemorialModel.ts), the solid block (terrain.ts) and the way the traffic goes round it (roadIslands.ts).
 *
 * Sourced (HISTORY.md H-038): unveiled 2 February 1905; until 2008 it stood where Thames, Severn and Coquet Streets
 * met, at the north end of the business street, facing south; 12 m high; bluestone base, granite and marble above; a
 * recumbent marble lion with a fountain basin at the foot and "Trooper Jack" with a rifle on top.
 * A lamp on a granite pier stands at each corner of the lowest step, with a low rail between the piers on the two sides:
 * two postcards of the street, sent from Oamaru on 24 August 1914. In June 1914 the Gasworks Manager asked for two of the
 * lamps to be lit (H-064), so two burn after dark; which two is our choice.
 * Estimated: every size but the 12 m, measured off the postcards and photographs of 1986 and 2008.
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

/** The four corner lamps, real metres from the middle of the memorial and above the road (estimates, off the postcards). */
export const MEMORIAL_LAMPS = {
  /** Middle of each pier, along both axes: the piers stay inside the lowest step, so inside the solid part. */
  at: 2.88,
  /** Middle of the lantern's glass. */
  flameM: 3.54,
  /** The two that burn: the pair beside the lion, towards the business street. Signs of x and z. */
  lit: [[-1, 1], [1, 1]],
} as const;
