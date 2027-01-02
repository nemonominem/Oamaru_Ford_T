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
 * Sizes (H-158): the report of the unveiling (Otago Witness, 8 February 1905) writes the foundation, the steps, the base, the
 * curved stone, the panels and the total height; everything between is read off two photographs of 1905 solved together
 * (tools/measure/solid/troopers-memorial.json), margins 1 to 7 cm. Drawn at its full size since Thames Street has its true
 * width (C-228); until then it stood at three quarters.
 * Licence: the game has no Coquet Street and its Severn Street runs beside Thames Street, so the memorial stands at the
 * north end of Thames Street, just short of the corner where the road round to Severn Street begins.
 *
 * In the layout of 1911 (town.ts) it has no licence: it stands where it stood in 1914 and looks down Thames Street (PLAN_MEMORIAL, C-270).
 *
 * World axes: east is +x, north is -z. Pure data: no three.js, no DOM.
 */
import { streetFrame, type StreetFrame } from './streetFrame';
import { TOWN } from './town';
import { PLAN_MEMORIAL, PLAN_MEMORIAL_TURN_DEG, TOWN_PLACE, toGame } from './townPlan';

/** Half widths and heights above the road, metres. `W` in a note: written in 1905; the rest is read off the photographs. */
export const MEMORIAL = {
  /**
   * First tier; each tier 1 ft high with a tread of 18 in (W). The report gives the foundation 22 ft 4 in square, 6.81 m; the
   * photographs scaled by the written height give 6.65 m. The written 7 ft 6 in panels agree with the height, so it leads.
   */
  foot: { half: 3.325, top: 0.305 },
  step: { half: 2.868, top: 0.61 },
  /** Splayed bluestone base, 2 ft 6 in (W 0.76): an upright lip, then a slope to the foot of the block. */
  lip: { half: 2.456, top: 0.925 },
  block: { half: 1.846, foot: 1.394, top: 2.84 },
  /** Curved base of grey granite, about 6 ft (W 1.83) from the ox moulding at its foot to its cap. */
  sweep: { footHalf: 1.571, foot: 3.02, topHalf: 0.974, top: 4.59 },
  cap: { half: 1.051, top: 4.743 },
  /** Marble band with the shields, crown and rifles, front and rear. */
  frieze: { half: 0.96, top: 5.09 },
  socle: { half: 0.87, top: 5.42 },
  pedestal: { half: 0.78, capHalf: 0.867, top: 6.08 },
  /** Columns at the corners and four slabs 7 ft 6 in high (W 2.29) between them. */
  order: { half: 0.645, column: 0.103, panelHalf: 0.53, top: 8.38 },
  entablature: { half: 0.745, corniceHalf: 0.975, top: 8.965, gable: 0.31 },
  attic: { half: 0.684, top: 9.546 },
  rock: { half: 0.475, top: 9.868 },
  /** Top of the trooper's hat: 40 ft 6 in from the ground (W). */
  top: 12.34,
  /** Lion on its platform before the block, and the basin. */
  lion: { half: 1.285, high: 1.29, platformHalf: 1.265, lowerHalf: 1.6, front: 2.8 },
  /** The middle of the lion's plinth, before the middle of the memorial. */
  lionZ: 2.23,
  basin: { radius: 0.4, rim: 1.92 },
  /** Corner piers, middle to middle along both axes, and their lamps. */
  pier: { at: 3.023, half: 0.265, topHalf: 0.215, top: 1.552, lampTop: 3.843 },
  /** Two stanchions between the piers on the three closed sides, with a rail below and chains hung above. */
  stanchion: { high: 0.74, rail: 0.1, chain: 0.6, sag: 0.18 },
} as const;

/** Where it stands in the town of now. */
export const MEMORIAL_PLACE_NOW = { x: -104, z: -134 } as const;
const PLACE_1911 = toGame('thames', ...PLAN_MEMORIAL);

export interface MemorialSpec { id: string; x: number; z: number; /** Its turn with the street, about its own middle; none in the town of now. */ frame?: StreetFrame; half: number; heightM: number }
export const TROOPERS_MEMORIAL: MemorialSpec = {
  id: 'troopers-memorial',
  ...(TOWN === '1911' ? { ...PLACE_1911, frame: streetFrame(PLACE_1911, TOWN_PLACE.thamesLeanDeg + PLAN_MEMORIAL_TURN_DEG) } : MEMORIAL_PLACE_NOW),
  /** Half the width of the foundation: the solid part. */
  half: MEMORIAL.foot.half,
  heightM: MEMORIAL.top,
};

/**
 * What is cut into the slab on the front, "in easily-read lettering, sunk and gilded" (Otago Witness, 8 February 1905, which prints it in
 * full; the lines, their places and "1899" for the paper's "1898" are those of the photograph Waitaki 100061). Two names are mended after
 * the photograph: the paper's scan reads "Aitkenhcad" and "Mlew" (Thomas McLew).
 */
export const MEMORIAL_INSCRIPTION = {
  head: ['In Honour', 'of', 'The Men from North Otago', 'who gave their lives for the Empire', 'in the South African War', '1899-1902'],
  names: [
    ['Captain', 'R. G. Tubman'], ['Lieut.', 'J. H. Parker'], ['Sergeant', 'A. Aitkenhead'], ['', 'A. M. Reid'], ['', 'J. C. Power'], ['Corporal', 'A. Firth'],
    ['', 'J. R. Lamont'], ['Trooper', 'H. J. Booth'], ['', 'J. Bruce'], ['', 'D. Clarke'], ['', 'A. H. Macdonald'], ['', 'L. H. Marcks'],
    ['', 'T. McLew'], ['', 'G. J. Neish'], ['', 'T. Rodgers'], ['', 'W. H. Stock'],
  ],
  /** Shares of the slab's height, from its top: the first line, the step from line to line; of its width: where the names begin, how high a capital is to a step. */
  first: 0.054, step: 0.0393, namesFrom: 0.455, capital: 0.49,
} as const;

/** The four corner lamps, metres from the middle of the memorial and above the road. */
export const MEMORIAL_LAMPS = {
  at: MEMORIAL.pier.at,
  /** Middle of the lantern's glass. */
  flameM: 3.35,
  /** The two that burn: the pair beside the lion, towards the business street (a guess). Signs of x and z. */
  lit: [[-1, 1], [1, 1]],
} as const;
