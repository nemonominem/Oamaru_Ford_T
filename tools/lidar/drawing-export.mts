import '../../tests/setup-node.mjs';
import { ACTIVE_GUTTER_RULE, ACTIVE_TYNE_CHANNEL_RULE, FOOTPATH_RECTS, ROAD_RIBBON_SPECS, derivedThamesGutterSpans, thamesFootpathSide } from '../../src/sim/terrain.ts';
import { GROUND_MESH_STEP_M } from '../../src/sim/countryside.ts';
import {
  GUTTER_SLABS,
  GUTTER_SPANS,
  THAMES_CENTRE_X,
  THAMES_CROSSING,
  THAMES_KERB,
  THAMES_KERBSIDE,
  THAMES_KERB_HALF,
} from '../../src/sim/thamesStreet.ts';
import { THAMES_FRAME } from '../../src/sim/town1911.ts';
import { TOWN_PLACE } from '../../src/sim/townPlan.ts';

const layout = process.env.OAMARU_TOWN === '1911' ? '1911' : 'now';
console.log(JSON.stringify({
  layout,
  townPlace: TOWN_PLACE,
  thamesFrame1911: THAMES_FRAME,
  nowWorldThamesTable: {
    centreX: THAMES_CENTRE_X,
    kerbHalf: THAMES_KERB_HALF,
    kerb: THAMES_KERB,
    kerbside: THAMES_KERBSIDE,
    gutterSpans: GUTTER_SPANS,
    crossing: THAMES_CROSSING,
    slabs: GUTTER_SLABS,
  },
  meshRule: {
    gutterReachM: GROUND_MESH_STEP_M,
    note: 'Rendered reach is 0; detailed mesh reach is GROUND_MESH_STEP_M and its separate mesh-only drop is recorded in the source witness register.',
  },
  activeGutterRule: ACTIVE_GUTTER_RULE,
  activeTyneChannelRule: ACTIVE_TYNE_CHANNEL_RULE,
  drawingRules: {
    thamesCutterEnd: ACTIVE_GUTTER_RULE.layout === '1911' ? 'active-road:zMax' : 'held-now:110.8',
    crossingSlabCount: ACTIVE_GUTTER_RULE.layout === '1911' ? 0 : GUTTER_SLABS.count,
    guessRecords: ACTIVE_GUTTER_RULE.layout === '1911'
      ? ['harden/thames-gutter-1911.json', 'harden/thames-tyne-drawing-1911.json']
      : [],
  },
  derivedThamesGutterSpans: derivedThamesGutterSpans(),
  roads: ROAD_RIBBON_SPECS.map((road, index) => ({ index, ...road })),
  footpaths: FOOTPATH_RECTS.map((footpath, index) => ({ index, ...footpath, thamesSide: thamesFootpathSide(footpath) })),
}, null, 2));
