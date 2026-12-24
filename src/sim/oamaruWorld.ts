import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mountModel } from './assetModels';
import { RAIL_FLANGE_DEPTH, SHUNTER_CONSIST, findRailRig, poseRailRig, type RailVehicleRig } from './railStock';
import { buildBoundaryFence } from './boundaryFence';
import { GRASS_VERTEX_COLOUR, GROUND_MESH, GROUND_MESH_STEP_M, buildCountryside, gateTrackWear, isCountrysideBuilt } from './countryside';
import { tagKind } from '../qa/renderBreakdown';
import {
  FLOUR_MILL,
  FOOTPATH_RECTS,
  THAMES_NORTH_WALK_SPANS,
  HARBOUR_PROMENADE_SPEC,
  HARBOUR_PROMENADE_SEGMENTS,
  RADIATOR_STANDPIPE,
  ROAD_OBSTRUCTIONS,
  ROAD_POTHOLES,
  ROAD_RIBBON_SPECS,
  SIDE_STREET_BLOCKADES,
  TELEGRAPH_POLE_SPECS,
  WHARF_MOORING_BOLLARDS,
  TREE_GUARD_COORDS,
  WHARF_DECK_SPEC,
  MOORED_STEAMER_SPEC,
  checkTussockPlacement,
  getRenderedGroundHeight,
  getTerrainHeightAndSurface,
  sampleFootprintGround,
} from './terrain';
import type { FootprintAuditEntry } from './oamaruTraffic';
import {
  HARBOUR_SIDING_Z,
  NZR_HALF_GAUGE,
  RAIL_LOOK,
  railProud,
  SHUNTER_BOXES,
  SHUNTER_OFFSETS,
  SIDING_BUFFER_X,
  WHARF_BUFFER_X,
  WHARF_TRACK_Z,
  harbourRailAt,
  shunterArcLength,
  shunterTimeFor,
  makeRailPath,
  HARBOUR_RAIL_SEGMENTS,
  type RailPath,
} from './harbourRail';
import { HARBOUR_LINK, KEEPER_HUT, LEVEL_CROSSING_ROADS, MAIN_LINE, MAIN_LINE_Z, type Railway } from './railway';
import { buildKeeperHut } from './keeperHut';
import { MEMORIAL_LAMPS, MEMORIAL_SCALE, TROOPERS_MEMORIAL } from './troopersMemorial';
import { buildMemorialLitGlass, buildTroopersMemorial, MEMORIAL_GLASS } from './troopersMemorialModel';

/** U-059: one part of the shunting train as the car meets it. */
export interface TrainObstacle {
  x: number;
  z: number;
  yaw: number;
  box: { halfWidth: number; front: number; rear: number };
  vx: number;
  vz: number;
}
import { SignStyle, TextureBundle } from './textures';
import { HarbourWater, createHarbourWater } from './waterSurface';
import { OVERHAUL_POC_BLOCK, MaterialToken, SURFACE_PALETTE, isInOverhaulPocBlock } from './render/palette';
import { applyLibraryMaterials, createMaterialLibrary } from './render/materialLibrary';
import { buildVerandaShopfronts } from './render/shopfronts';
import type { Chimney } from './render/chimneySmoke';
import { DRAW_RULES, tileGround, tileInstances } from './render/drawBudget';

// Match OamaruViewport.tsx main & recording camera planes (24-bit depth buffer).
export const WORLD_CAMERA_NEAR = 0.12;
export const WORLD_CAMERA_FAR = 520;
export const DEPTH_BUFFER_BITS = 24;
export const DEPTH_STEP_250M =
  (250 * 250 * (WORLD_CAMERA_FAR - WORLD_CAMERA_NEAR)) /
  (WORLD_CAMERA_NEAR * WORLD_CAMERA_FAR * (Math.pow(2, DEPTH_BUFFER_BITS) - 1));
// Minimum wall-to-detail relief offset: comfortably exceeds one 250 m depth quantum (~3.1 cm).
export const FACADE_MIN_PROUD = 0.055;

export interface OamaruWorldHandle {
  group: THREE.Group;
  update: (elapsedTime: number, timeHour?: number, view?: THREE.Vector3) => void;
  getTrainPos: () => { x: number; z: number };
  /** U-059: Race keeps the shunter in the yard, off the quay and the wharf mouth. */
  setTrainRaceMode: (race: boolean) => void;
  /** QA: put the shunter at arc length s on the harbour line (shifts its clock; the next update moves it there). */
  placeShunterForQa: (s: number) => { s: number; race: boolean };
  getShunterForQa: () => {
    s: number;
    loco: { x: number; z: number; tx: number; tz: number };
    /** The last wagon (the one a car following the train meets first). */
    wagon: { x: number; z: number; tx: number; tz: number };
    wagons: { x: number; z: number; tx: number; tz: number }[];
    /** Rail vehicles whose generated model has replaced the primitive fallback. */
    modelsMounted: number;
    race: boolean;
  };
  /** U-059: the engine and each wagon as solid boxes for the car (car-footprint convention), with velocity. */
  getTrainObstacles: (frameDt: number) => TrainObstacle[];
  /** C-098: the drawn group of each street prop, by ROAD_OBSTRUCTIONS id, for a contact world that knocks them about. */
  getRoadObstructionGroups: () => ReadonlyMap<string, THREE.Group>;
  /** C-026: the train on the main line, as the railway has it (empty list: the line is clear). */
  setMainLineTrain: (vehicles: ReturnType<Railway['vehicles']>, dir: number) => void;
  getFootprintEntries: () => readonly FootprintAuditEntry[];
  /** C-113: the top of every chimney pot the buildings have, in world metres. */
  getChimneys: () => readonly Chimney[];
  getWalkableMeshes: () => readonly THREE.Object3D[];
  getTussockCoords: () => readonly [number, number][];
  getTussockGroupCount: () => number;
  setAtmosphereVisuals: (
    wetness: number,
    snowCover: number,
    nightFactor: number,
    skyColor: THREE.Color,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    overrides?: { gasStreetLampsLit?: boolean | null; windowLightsLit?: boolean | null }
  ) => void;
  /** C-116 visual overhaul proof of concept: which buildings take library materials, and how many materials the library made. */
  getOverhaulPocInfo: () => {
    block: typeof OVERHAUL_POC_BLOCK;
    buildings: readonly string[];
    swappedMeshMaterials: number;
    libraryMaterials: number;
  };
  dispose: () => void;
}

type ArchitecturalVariant =
  | 'italianate-verandah'
  | 'corinthian-temple'
  | 'grain-hoist'
  | 'venetian-gothic'
  | 'greek-revival'
  | 'carriage-arch'
  | 'portico-palazzo'
  | 'clocktower-civic';

interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  facing: 'north' | 'south' | 'east' | 'west';
  variant: ArchitecturalVariant;
  title: string;
  subtitle: string;
  signBg?: string;
  signStyle?: SignStyle;
}

export function buildOamaruWorld(textures: TextureBundle, isSoftwareGl: boolean): OamaruWorldHandle {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  const worldFootprintEntries: FootprintAuditEntry[] = [];
  const walkableMeshes: THREE.Object3D[] = [];

  // ---------------------------------------------------------------------------
  // 1. Extended Continuous Heightfield Terrain Mesh (covering Severn to Harbour & Wanbrow Summit)
  // ---------------------------------------------------------------------------
  // C-157: the limits live in countryside.ts, which carries the land on past them.
  const terrainW = GROUND_MESH.maxX - GROUND_MESH.minX;
  const terrainD = GROUND_MESH.maxZ - GROUND_MESH.minZ;
  const centerX = (GROUND_MESH.minX + GROUND_MESH.maxX) / 2;
  const centerZ = (GROUND_MESH.minZ + GROUND_MESH.maxZ) / 2;
  const segX = terrainW / GROUND_MESH_STEP_M;
  const segZ = terrainD / GROUND_MESH_STEP_M;
  const terrainGeo = track(new THREE.PlaneGeometry(terrainW, terrainD, segX, segZ));
  terrainGeo.rotateX(-Math.PI / 2);

  const vergeWear = (x: number, z: number): number => {
    let nearest = 99;
    // Worn verges follow the same road list that builds the road meshes (terrain.ts).
    for (let r = 0; r < ROAD_RIBBON_SPECS.length; r++) {
      const road = ROAD_RIBBON_SPECS[r];
      const dx = x < road.xMin ? road.xMin - x : x > road.xMax ? x - road.xMax : 0;
      const dz = z < road.zMin ? road.zMin - z : z > road.zMax ? z - road.zMax : 0;
      nearest = Math.min(nearest, Math.hypot(dx, dz));
    }
    if (nearest < 0.4) return 1;
    if (nearest < 3.2) return 1 - (nearest - 0.4) / 2.8;
    return 0;
  };

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const worn = new Float32Array(posAttr.count);
  const cGrass = new THREE.Color(GRASS_VERTEX_COLOUR);
  const cMacadam = new THREE.Color(0xb2a389);
  const cGravel = new THREE.Color(0x9a8b70);
  const cCobble = new THREE.Color(0x524f4b);
  const cMud = new THREE.Color(0x544230);
  const cSand = new THREE.Color(0x9b8d72);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i) + centerX;
    const vz = posAttr.getZ(i) + centerZ;
    posAttr.setX(i, vx);
    posAttr.setZ(i, vz);

    const { height, surface } = getTerrainHeightAndSurface(vx, vz, true, true);
    const finalY = vx > 107 ? -1.8 : height;
    posAttr.setY(i, finalY);

    if (surface === 'cobbles') tmpColor.copy(cCobble);
    else if (surface === 'macadam') tmpColor.copy(cMacadam);
    else if (surface === 'gravel') tmpColor.copy(cGravel);
    else if (surface === 'mud') tmpColor.copy(cMud);
    else if (vx > 102) tmpColor.copy(cSand);
    else tmpColor.copy(cGrass);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
    if (surface === 'grass') worn[i] = Math.max(vergeWear(vx, vz), gateTrackWear(vx, vz));
    else if (surface !== 'water') worn[i] = 1;
    if (vx > 102 && vx < 108) worn[i] = Math.max(worn[i], 0.7);
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.setAttribute('worn', new THREE.BufferAttribute(worn, 1));
  terrainGeo.computeVertexNormals();

  const snowUniform = { value: 0 };

  // C-116: one material library for the whole world (stone tokens, ground surface tokens).
  const materialLibrary = createMaterialLibrary({ maxAnisotropy: textures.limestone.anisotropy });
  disposables.push(materialLibrary);
  const applySnowMixShader = (
    mat: THREE.MeshStandardMaterial,
    snowWeight: number,
    snowHex: number
  ) => {
    const snowAlbedo = new THREE.Color(snowHex);
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSnowCover = snowUniform;
      shader.uniforms.uSnowWeight = { value: snowWeight };
      shader.uniforms.uSnowAlbedo = { value: snowAlbedo };
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uSnowCover;\nuniform float uSnowWeight;\nuniform vec3 uSnowAlbedo;'
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  if (uSnowCover > 0.001) {
    float snowMix = clamp(uSnowCover * uSnowWeight, 0.0, 0.95);
    float texLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    vec3 snowSurface = uSnowAlbedo * mix(0.84, 1.03, clamp(sqrt(max(texLuma, 0.0)), 0.0, 1.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, snowSurface, snowMix);
  }`
        );
    };
    mat.customProgramCacheKey = () => 'snow-surface';
  };

  const terrainSnowAlbedo = new THREE.Color(0xeef3f8);
  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.grass,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.wornMap = { value: textures.wornEarth };
    shader.uniforms.uSnowCover = snowUniform;
    shader.uniforms.uSnowAlbedo = { value: terrainSnowAlbedo };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float worn;\nvarying float vWorn;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvWorn = worn;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D wornMap;\nvarying float vWorn;\nuniform float uSnowCover;\nuniform vec3 uSnowAlbedo;'
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D(map, vMapUv);
  vec4 wornDiffuse = texture2D(wornMap, vMapUv);
  sampledDiffuseColor = mix(sampledDiffuseColor, wornDiffuse, clamp(vWorn, 0.0, 1.0));
  #ifdef DECODE_VIDEO_TEXTURE
    sampledDiffuseColor = sRGBTransferEOTF(sampledDiffuseColor);
  #endif
  diffuseColor *= sampledDiffuseColor;
#endif`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  if (uSnowCover > 0.001) {
    float snowMix = clamp(uSnowCover * 0.9, 0.0, 0.95);
    float texLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    vec3 snowSurface = uSnowAlbedo * mix(0.86, 1.03, clamp(sqrt(max(texLuma, 0.0)), 0.0, 1.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, snowSurface, snowMix);
  }`
      );
  };
  terrainMat.customProgramCacheKey = () => 'terrain-worn-snow';
  // C-139: one mesh per 40 m tile over the same vertices, so the ground behind the camera is not drawn.
  const terrain = new THREE.Group();
  terrain.name = 'terrain';
  tileGround(terrainGeo, segX, segZ, DRAW_RULES.groundTileM / (terrainW / segX)).forEach((tileGeo) => {
    const tile = new THREE.Mesh(track(tileGeo), terrainMat);
    tile.receiveShadow = true;
    tile.userData.surfaceLabel = 'terrain';
    terrain.add(tile);
    walkableMeshes.push(tile);
  });
  group.add(terrain);

  tagKind(group, 'terrain');

  // ---------------------------------------------------------------------------
  // 2. Extended Urban Circuit Road Ribbons
  // ---------------------------------------------------------------------------
  const addRoadRibbon = (
    xMin: number,
    xMax: number,
    zMin: number,
    zMax: number,
    segsX: number,
    segsZ: number,
    material: THREE.Material,
    yLift = 0.028,
    surfaceLabel = 'macadam',
    uvOpts?: {
      xOrigin?: number;
      xSpan?: number;
      zOrigin?: number;
      zSpan?: number;
    }
  ) => {
    const w = xMax - xMin;
    const d = zMax - zMin;
    const cx = (xMin + xMax) * 0.5;
    const cz = (zMin + zMax) * 0.5;
    const geo = track(new THREE.PlaneGeometry(w, d, segsX, segsZ));
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const wx = cx + p.getX(i);
      const wz = cz + p.getZ(i);
      const h = getTerrainHeightAndSurface(wx, wz, true, true).height;
      p.setY(i, h + yLift);
      if (uvOpts && uv) {
        const u = uvOpts.xOrigin !== undefined && uvOpts.xSpan ? (wx - uvOpts.xOrigin) / uvOpts.xSpan : uv.getX(i);
        const v = uvOpts.zOrigin !== undefined && uvOpts.zSpan ? (wz - uvOpts.zOrigin) / uvOpts.zSpan : uv.getY(i);
        uv.setXY(i, u, v);
      }
    }
    if (uvOpts && uv) uv.needsUpdate = true;
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = true;
    mesh.userData.surfaceLabel = surfaceLabel;
    group.add(mesh);
    walkableMeshes.push(mesh);
  };

  const macadamMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.macadam,
      roughness: 0.92,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  applySnowMixShader(macadamMat, 0.8, 0xe4ebf2);

  // C-116 part 2: Thames and Tyne carriageway and kerb channels take their albedo from the surface
  // tokens (render/palette.ts); textures.ts keeps the grain, ruts and dung. Was near white in sun.
  const thamesTyneMat = materialLibrary.getSurface('road.shingle', textures.thamesTyneMacadam ?? textures.macadam);
  applySnowMixShader(thamesTyneMat, 0.8, 0xe4ebf2);

  const gutterChannelMat = materialLibrary.getSurface('road.channel', textures.gutterChannel ?? textures.footpathStone);
  applySnowMixShader(gutterChannelMat, 0.78, 0xe2e9f0);
  // The per-frame weather update starts from these token tints (not white), so the tokens hold.
  const cShingleTint = thamesTyneMat.color.clone();
  const cChannelTint = gutterChannelMat.color.clone();

  const cobbleMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.cobbles,
      normalMap: textures.cobblesNormal,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughness: 0.82,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  applySnowMixShader(cobbleMat, 0.8, 0xe2e9f0);

  const mudMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.mud,
      roughness: 0.58,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  applySnowMixShader(mudMat, 0.72, 0xdee5ed);

  // Circuit & Precinct Streets (built directly from shared ROAD_RIBBON_SPECS;
  // Thames & Tyne split/trimmed cleanly at intersections so differing road materials never Z-fight)
  const roadMaterialMap = {
    macadam: macadamMat,
    cobbles: cobbleMat,
    mud: mudMat,
  } as const;
  const THAMES_TYNE_TILE_LEN_Z = 14.0;
  ROAD_RIBBON_SPECS.forEach((spec) => {
    const spanX = spec.xMax - spec.xMin;
    const spanZ = spec.zMax - spec.zMin;
    if (spec.id === 'thames') {
      addRoadRibbon(spec.xMin, spec.xMax, spec.zMin, 110.8, spec.segsX, 64, thamesTyneMat, spec.yLift, spec.materialKind, {
        xOrigin: spec.xMin,
        xSpan: spanX,
        zOrigin: spec.zMin,
        zSpan: THAMES_TYNE_TILE_LEN_Z,
      });
      return;
    }
    if (spec.id === 'tyne') {
      const segs: [number, number, number][] = [
        [spec.zMin, -7.2, 26],
        [7.2, 110.8, 30],
      ];
      segs.forEach(([zA, zB, sz]) => {
        addRoadRibbon(spec.xMin, spec.xMax, zA, zB, spec.segsX, sz, thamesTyneMat, spec.yLift, spec.materialKind, {
          xOrigin: spec.xMin,
          xSpan: spanX,
          zOrigin: spec.zMin,
          zSpan: THAMES_TYNE_TILE_LEN_Z,
        });
      });
      return;
    }
    if (spec.id === 'harbour-west') {
      const segs: [number, number, number][] = [
        [spec.xMin, -111.5, 1],
        [-96.5, spec.xMax, 28],
      ];
      segs.forEach(([xA, xB, sx]) => {
        addRoadRibbon(xA, xB, spec.zMin, spec.zMax, sx, spec.segsZ, macadamMat, spec.yLift, spec.materialKind, {
          xOrigin: spec.xMin,
          xSpan: spanX,
          zOrigin: spec.zMin,
          zSpan: spanZ,
        });
      });
      return;
    }
    if (spec.id === 'itchen') {
      const segs: [number, number, number][] = [
        [spec.xMin, -111.5, 10],
        [-96.5, -30.8, 14],
        [-17.2, spec.xMax, 24],
      ];
      segs.forEach(([xA, xB, sx]) => {
        addRoadRibbon(xA, xB, spec.zMin, spec.zMax, sx, spec.segsZ, macadamMat, spec.yLift, spec.materialKind, {
          xOrigin: spec.xMin,
          xSpan: spanX,
          zOrigin: spec.zMin,
          zSpan: spanZ,
        });
      });
      return;
    }
    if (spec.id === 'north-civic') {
      addRoadRibbon(spec.xMin, -111.5, spec.zMin, spec.zMax, 12, spec.segsZ, macadamMat, spec.yLift, spec.materialKind, {
        xOrigin: spec.xMin,
        xSpan: spanX,
        zOrigin: spec.zMin,
        zSpan: spanZ,
      });
      return;
    }
    addRoadRibbon(
      spec.xMin,
      spec.xMax,
      spec.zMin,
      spec.zMax,
      spec.segsX,
      spec.segsZ,
      roadMaterialMap[spec.materialKind],
      spec.yLift,
      spec.materialKind
    );
  });

  // Narrow stone-paved kerb channels (gutters) along both sides of Thames and Tyne Streets (C-066 / H-039)
  const addKerbGutterStrip = (
    xMin: number,
    xMax: number,
    zMin: number,
    zMax: number,
    yLift: number,
    mirrorU: boolean
  ) => {
    const w = xMax - xMin;
    const d = zMax - zMin;
    const cx = (xMin + xMax) * 0.5;
    const cz = (zMin + zMax) * 0.5;
    const segsZ = Math.max(2, Math.round(d / 4));
    const geo = track(new THREE.PlaneGeometry(w, d, 1, segsZ));
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const wx = cx + p.getX(i);
      const wz = cz + p.getZ(i);
      const h = getTerrainHeightAndSurface(wx, wz, true, true).height;
      p.setY(i, h + yLift);
      if (uv) {
        const u = mirrorU ? 1 - uv.getX(i) : uv.getX(i);
        const v = (wz - zMin) / 5.5;
        uv.setXY(i, u, v);
      }
    }
    if (uv) uv.needsUpdate = true;
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, gutterChannelMat);
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  const thamesGutterSpans: readonly [number, number][] = [
    ...THAMES_NORTH_WALK_SPANS,
    [-57.8, -10.8],
    [10.8, 105],
  ];
  thamesGutterSpans.forEach(([zA, zB]) => {
    addKerbGutterStrip(-111.5, -110.92, zA, zB, 0.032, false);
    addKerbGutterStrip(-97.08, -96.5, zA, zB, 0.032, true);
  });

  const tyneGutterSpans: readonly [number, number][] = [
    [-95, -75.2],
    [-60.8, -11.8],
    [11.8, 109.5],
  ];
  tyneGutterSpans.forEach(([zA, zB]) => {
    addKerbGutterStrip(-30.8, -30.26, zA, zB, 0.034, false);
    addKerbGutterStrip(-17.74, -17.2, zA, zB, 0.034, true);
  });

  // Raised Oamaru Whitestone Flagstone Footpaths & Dressed Bluestone Kerbs
  const footpathMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.footpathStone,
      roughness: 0.88,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  applySnowMixShader(footpathMat, 0.8, 0xe8eff6);
  const kerbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb7aa92,
      roughness: 0.84,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  const addFootpathBlock = (
    xMin: number,
    xMax: number,
    zMin: number,
    zMax: number,
    kerbEdge: 'north' | 'south' | 'east' | 'west'
  ) => {
    const w = xMax - xMin;
    const d = zMax - zMin;
    const cx = (xMin + xMax) * 0.5;
    const cz = (zMin + zMax) * 0.5;
    const segsX = Math.max(4, Math.round(w / 3));
    const segsZ = Math.max(2, Math.round(d / 2));

    // Top flagstone surface matching getRenderedGroundHeight(wx, wz)
    const topGeo = track(new THREE.PlaneGeometry(w, d, segsX, segsZ));
    topGeo.rotateX(-Math.PI / 2);
    const tp = topGeo.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const wx = cx + tp.getX(i);
      const wz = cz + tp.getZ(i);
      const h = getTerrainHeightAndSurface(wx, wz, true, true).height + 0.144;
      tp.setY(i, h);
    }
    topGeo.computeVertexNormals();
    const topMesh = new THREE.Mesh(topGeo, footpathMat);
    topMesh.position.set(cx, 0, cz);
    topMesh.receiveShadow = true;
    topMesh.userData.surfaceLabel = 'footpath';
    group.add(topMesh);
    walkableMeshes.push(topMesh);

    // Solid vertical stone side skirts extending 0.34m down into the ground so edges never levitate
    const skirtDepth = 0.34;
    const addSideSkirt = (sx1: number, sz1: number, sx2: number, sz2: number, segs: number, normalSign: number) => {
      const sGeo = track(new THREE.PlaneGeometry(Math.hypot(sx2 - sx1, sz2 - sz1), skirtDepth, segs, 1));
      const sp = sGeo.attributes.position;
      const dx = sx2 - sx1;
      const dz = sz2 - sz1;
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len;
      const tz = dz / len;
      for (let i = 0; i < sp.count; i++) {
        const u = sp.getX(i) / len + 0.5;
        const v = sp.getY(i); // +skirtDepth/2 top, -skirtDepth/2 bottom
        const wx = sx1 + dx * u;
        const wz = sz1 + dz * u;
        const topY = getTerrainHeightAndSurface(wx, wz, true, true).height + 0.144;
        const y = v > 0 ? topY : topY - skirtDepth;
        sp.setXYZ(i, wx, y, wz);
      }
      // Orient plane facing outward via index winding check
      if (normalSign < 0) {
        const idx = sGeo.index;
        if (idx) {
          for (let i = 0; i < idx.count; i += 3) {
            const b = idx.getX(i + 1);
            const c = idx.getX(i + 2);
            idx.setX(i + 1, c);
            idx.setX(i + 2, b);
          }
          idx.needsUpdate = true;
        }
      }
      void tx;
      void tz;
      sGeo.computeVertexNormals();
      const sMesh = new THREE.Mesh(sGeo, kerbMat);
      sMesh.receiveShadow = true;
      group.add(sMesh);
    };
    addSideSkirt(xMin, zMax, xMax, zMax, segsX, 1); // South edge (+Z)
    addSideSkirt(xMax, zMin, xMin, zMin, segsX, 1); // North edge (-Z)
    addSideSkirt(xMax, zMax, xMax, zMin, segsZ, 1); // East edge (+X)
    addSideSkirt(xMin, zMin, xMin, zMax, segsZ, 1); // West edge (-X)

    // Segmented dressed bluestone kerb beam sunk cleanly into ground along road edge
    const isEW = kerbEdge === 'north' || kerbEdge === 'south';
    const len = isEW ? w : d;
    const kerbSegs = Math.max(2, Math.round(len / 14));
    const segLen = len / kerbSegs;
    const kGeo = track(new THREE.BoxGeometry(isEW ? segLen + 0.04 : 0.26, 0.34, isEW ? 0.26 : segLen + 0.04));
    for (let s = 0; s < kerbSegs; s++) {
      const t = (s + 0.5) / kerbSegs;
      const kx = isEW ? xMin + len * t : kerbEdge === 'east' ? xMax - 0.12 : xMin + 0.12;
      const kz = isEW ? (kerbEdge === 'north' ? zMax - 0.12 : zMin + 0.12) : zMin + len * t;
      const kh = getTerrainHeightAndSurface(kx, kz, true).height;
      const kMesh = new THREE.Mesh(kGeo, kerbMat);
      kMesh.position.set(kx, kh - 0.155, kz);
      kMesh.receiveShadow = true;
      group.add(kMesh);
    }
  };

  FOOTPATH_RECTS.forEach((fp) => {
    addFootpathBlock(fp.xMin, fp.xMax, fp.zMin, fp.zMax, fp.kerbEdge);
  });

  // Road Potholes (rendered flush above road crown with dark crater & wet puddle core)
  const potholeRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x625747,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );
  const potholePitMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2f2820,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    })
  );
  const potholePuddleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b352c,
      normalMap: textures.cobblesNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.38,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    })
  );
  for (let i = 0; i < ROAD_POTHOLES.length; i++) {
    const ph = ROAD_POTHOLES[i];
    const baseRoadY = getTerrainHeightAndSurface(ph.x, ph.z, true).height;
    const phGroup = new THREE.Group();
    phGroup.position.set(ph.x, baseRoadY + 0.044, ph.z);
    phGroup.rotation.y = (i * 1.37) % (Math.PI * 2);

    const rimGeo = track(new THREE.RingGeometry(ph.radius * 0.68, ph.radius * 1.04, 16));
    rimGeo.rotateX(-Math.PI / 2);
    const rimMesh = new THREE.Mesh(rimGeo, potholeRimMat);

    const pitGeo = track(new THREE.CircleGeometry(ph.radius * 0.72, 16));
    pitGeo.rotateX(-Math.PI / 2);
    const pitMesh = new THREE.Mesh(pitGeo, potholePitMat);
    pitMesh.position.y = 0.002;
    pitMesh.scale.set(1.06, 1, 0.88);

    const puddleGeo = track(new THREE.CircleGeometry(ph.radius * 0.42, 12));
    puddleGeo.rotateX(-Math.PI / 2);
    const puddleMesh = new THREE.Mesh(puddleGeo, potholePuddleMat);
    puddleMesh.position.set(ph.radius * 0.08, 0.004, -ph.radius * 0.05);

    phGroup.add(rimMesh, pitMesh, puddleMesh);
    group.add(phGroup);
  }

  tagKind(group, 'roads and footpaths');

  // Occasional Small Road Obstructions (crates, wool bales, barrows, sawhorses, milk churns, a dray's spilt load in town, branches on country roads only)
  const crateWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x87623a, roughness: 0.86 }));
  const woolBurlapMat = track(new THREE.MeshStandardMaterial({ color: 0xa8926d, roughness: 0.96 }));
  const sawhorsePaintMat = track(new THREE.MeshStandardMaterial({ color: 0x9b2f26, roughness: 0.76 }));
  const churnZincMat = track(new THREE.MeshStandardMaterial({ color: 0x9ca4ab, roughness: 0.38, metalness: 0.78 }));
  const barkMat = track(new THREE.MeshStandardMaterial({ color: 0x4b3928, roughness: 0.95 }));
  const barrowWheelMat = track(new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.48, metalness: 0.78 }));
  const foliageMat = track(new THREE.MeshStandardMaterial({ color: 0x455b38, roughness: 0.9 }));
  const lanternAmberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffc15e,
      emissive: new THREE.Color(0xff9a2e),
      emissiveIntensity: 0.9,
      roughness: 0.25,
    })
  );

  const roadObstructionGroups = new Map<string, THREE.Group>();
  for (let i = 0; i < ROAD_OBSTRUCTIONS.length; i++) {
    const obs = ROAD_OBSTRUCTIONS[i];
    const obsPlacement = sampleFootprintGround(obs.x, obs.z, obs.radius * 1.4, obs.radius * 1.4, obs.yaw, 0.08);
    const oGroup = new THREE.Group();
    oGroup.position.set(obs.x, obs.kind === 'sawhorse' ? obsPlacement.floorY : obsPlacement.minGroundY, obs.z);
    oGroup.rotation.y = obs.yaw;

    if (obs.kind === 'crate') {
      const box1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.58, 0.76)), crateWoodMat);
      box1.position.set(-0.08, 0.29, 0);
      box1.castShadow = true;
      const box2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.38, 0.46)), crateWoodMat);
      box2.position.set(0.18, 0.19, 0.42);
      box2.rotation.y = 0.42;
      box2.castShadow = true;
      oGroup.add(box1, box2);
    } else if (obs.kind === 'wool-bales') {
      const bale1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.62, 0.64)), woolBurlapMat);
      bale1.position.set(0, 0.31, -0.1);
      bale1.castShadow = true;
      const bale2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.78, 0.54, 0.58)), woolBurlapMat);
      bale2.position.set(0.14, 0.27, 0.46);
      bale2.rotation.y = 0.28;
      bale2.castShadow = true;
      oGroup.add(bale1, bale2);
    } else if (obs.kind === 'wheelbarrow') {
      // Generated model (tools/assets/specs/wheelbarrow-1914.json, built with Blender) replaces the primitive
      // barrow below once its GLB has loaded; the primitive one stays as the fallback.
      const fallback: THREE.Object3D[] = [];
      // At rest as a real barrow stands: the wheel (tyre touching the ground) at the front, two legs under
      // the back of the tray, two separate handles rising behind (13 Dec playtest: the old tray hung tilted
      // over nothing and the handles were one solid plank).
      const trayBottom = 0.3;
      const tray = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.3, 0.86)), crateWoodMat);
      tray.position.set(0, trayBottom + 0.15, 0.02);
      tray.castShadow = true;
      const wheel = new THREE.Mesh(track(new THREE.TorusGeometry(0.2, 0.04, 6, 14)), barrowWheelMat);
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(0, 0.24, 0.6);
      const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 8)), barrowWheelMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.copy(wheel.position);
      const legGeo = track(new THREE.BoxGeometry(0.045, trayBottom, 0.045));
      [-0.24, 0.24].forEach((lx) => {
        const leg = new THREE.Mesh(legGeo, barkMat);
        leg.position.set(lx, trayBottom * 0.5, -0.3);
        fallback.push(leg);
      });
      // Handles: from the wheel axle, under the tray, out behind and up to hand height (front low, back high).
      const handleLen = 1.55;
      const handleRise = 0.32;
      const handleTilt = Math.asin(handleRise / handleLen);
      [-0.26, 0.26].forEach((hx) => {
        const handle = new THREE.Mesh(track(new THREE.BoxGeometry(0.045, 0.05, handleLen)), barkMat);
        handle.position.set(hx, 0.24 + handleRise * 0.5 + 0.02, 0.6 - (handleLen * Math.cos(handleTilt)) * 0.5);
        handle.rotation.x = handleTilt;
        fallback.push(handle);
      });
      fallback.push(tray, wheel, hub);
      mountModel(oGroup, 'wheelbarrow-1914', fallback);
    } else if (obs.kind === 'sawhorse') {
      const extraLegDrop = obsPlacement.floorY - obsPlacement.minGroundY + 0.08;
      const legLen = 0.86 + extraLegDrop;
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.16, 0.1)), sawhorsePaintMat);
      bar.position.set(0, 0.78, 0);
      bar.castShadow = true;
      [-0.56, 0.56].forEach((lx) => {
        const legA = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, legLen, 0.08)), crateWoodMat);
        legA.position.set(lx, 0.4 - extraLegDrop * 0.45, 0.16);
        legA.rotation.x = -0.36;
        legA.castShadow = true;
        const legB = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, legLen, 0.08)), crateWoodMat);
        legB.position.set(lx, 0.4 - extraLegDrop * 0.45, -0.16);
        legB.rotation.x = 0.36;
        legB.castShadow = true;
        oGroup.add(legA, legB);
      });
      const lantern = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.09, 0.22, 8)), lanternAmberMat);
      lantern.position.set(0, 0.97, 0);
      oGroup.add(bar, lantern);
    } else if (obs.kind === 'milk-churns') {
      const churnOffsets: [number, number, number][] = [
        [-0.22, 0, -0.12],
        [0.24, 0, -0.05],
        [0.02, 0, 0.28],
      ];
      churnOffsets.forEach(([cx, cy, cz], ci) => {
        const body = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.18, 0.62, 10)), churnZincMat);
        body.position.set(cx, cy + 0.31, cz);
        body.castShadow = true;
        const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.15, 0.14, 10)), churnZincMat);
        neck.position.set(cx, cy + 0.68, cz);
        if (ci === 2) {
          body.rotation.z = 0.14;
        }
        oGroup.add(body, neck);
      });
    } else if (obs.kind === 'dray-spill') {
      // C-125: part of a carrier's load slid off the tail of a dray: sawn deals and a chaff sack, one deal
      // fallen across the sack so the heap stands up off the road and reads from the driver's seat.
      // Shares the crate timber and wool-bale burlap materials (C-116 rule 1: no new inline materials).
      // Deal: 1.8 m x 0.225 m x 0.075 m (6 ft of 9 x 3 in).
      const DEAL_T = 0.075;
      const dealGeo = track(new THREE.BoxGeometry(1.8, DEAL_T, 0.225));
      [
        [0.02, -0.4, 0.05],
        [0.1, 0.38, -0.07],
      ].forEach(([px, pz, pyaw]) => {
        const deal = new THREE.Mesh(dealGeo, crateWoodMat);
        deal.position.set(px, DEAL_T * 0.5, pz);
        deal.rotation.y = pyaw;
        deal.castShadow = true;
        deal.receiveShadow = true;
        oGroup.add(deal);
      });
      // Chaff sack on its side between the two deals, slumped (local x is world up after the roll).
      const SACK_R = 0.24;
      const SACK_SLUMP = 0.7;
      const sackTop = SACK_R * SACK_SLUMP * 2;
      const sack = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, SACK_R, 0.72, 9)), woolBurlapMat);
      sack.rotation.z = Math.PI / 2;
      sack.scale.set(SACK_SLUMP, 1, 1);
      sack.position.set(0.55, sackTop * 0.5, 0);
      sack.castShadow = true;
      const sackNeck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.15, 0.14, 8)), woolBurlapMat);
      sackNeck.rotation.z = Math.PI / 2;
      sackNeck.position.set(0.12, 0.13, 0);
      oGroup.add(sack, sackNeck);
      // Third deal: low end on the road, high end on the sack.
      const tilt = Math.asin(sackTop / 1.8);
      const leaning = new THREE.Mesh(dealGeo, crateWoodMat);
      leaning.rotation.set(0, 0.12, tilt, 'YXZ');
      leaning.position.set(0.85 - 0.9 * Math.cos(tilt), sackTop * 0.5 + DEAL_T * 0.5, -0.04);
      leaning.castShadow = true;
      oGroup.add(leaning);
    } else if (obs.kind === 'branch') {
      const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.15, 1.8, 7)), barkMat);
      trunk.rotation.z = Math.PI / 2 - 0.08;
      trunk.position.set(0, 0.16, 0);
      trunk.castShadow = true;
      const tuft1 = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.36, 0)), foliageMat);
      tuft1.position.set(0.65, 0.32, 0.12);
      tuft1.castShadow = true;
      const tuft2 = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.28, 0)), foliageMat);
      tuft2.position.set(0.25, 0.28, -0.2);
      oGroup.add(trunk, tuft1, tuft2);
    } else {
      // C-125: every kind needs its own branch above; an unknown kind must not fall back to some other prop.
      const unknownKind: never = obs.kind;
      throw new Error(`Road obstruction ${obs.id}: no model for kind '${String(unknownKind)}'`);
    }

    group.add(oGroup);
    roadObstructionGroups.set(obs.id, oGroup);
  }

  // Start / Finish 1914 Trial Timber Banner Arch spanning Harbour Street at x = -56
  const startBaseH = getRenderedGroundHeight(-56, 0);
  const bannerPostMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.85 }));
  const bannerTex = textures.createSignTexture(
    'Oamaru Motor Carnival · 1914',
    'Start / Finish · Victorian Urban Circuit',
    '#221b15',
    '#e8c474'
  );
  const bannerMat = track(new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.6 }));

  const archGroup = new THREE.Group();
  archGroup.position.set(-56, startBaseH, 0);
  [-7.5, 7.5].forEach((pz, pIdx) => {
    const postPlacement = sampleFootprintGround(-56, pz, 0.36, 0.36, 0, 0.35);
    const postBotLocal = postPlacement.minGroundY - 0.35 - startBaseH;
    const postH = 6.2 - postBotLocal;
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.17, postH, 10)), bannerPostMat);
    post.position.set(0, postBotLocal + postH * 0.5, pz);
    post.castShadow = true;
    archGroup.add(post);
    worldFootprintEntries.push({
      id: pIdx === 0 ? 'start-arch-north-post' : 'start-arch-south-post',
      title: pIdx === 0 ? 'Start Banner Arch North Post' : 'Start Banner Arch South Post',
      kind: 'structure',
      x: -56,
      z: pz,
      width: 0.22,
      depth: 0.22,
      yaw: 0,
      group: post,
    });
  });
  const bannerBoard = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 1.4, 15.6)), bannerMat);
  bannerBoard.position.set(0, 5.4, 0);
  bannerBoard.castShadow = true;
  archGroup.add(bannerBoard);

  // Two strings of faded red/white/blue triangular cloth bunting across Harbour Street near the start arch (> 4.5 m clear)
  {
    const buntingStrings = [
      { worldX: -58.8, zStart: -11.9, zEnd: 8.85, endY: startBaseH + 6.35, sag: 0.85, flagCount: 26 },
      { worldX: -51.2, zStart: -11.9, zEnd: 8.85, endY: startBaseH + 6.35, sag: 0.85, flagCount: 26 },
    ];
    const cordSegsPerString = 18;
    const cordSegGeo = track(new THREE.BoxGeometry(0.016, 0.016, 1));
    const cordMat = track(new THREE.MeshStandardMaterial({ color: 0x9b8e75, roughness: 0.92 }));
    const cordMesh = new THREE.InstancedMesh(cordSegGeo, cordMat, buntingStrings.length * cordSegsPerString);
    cordMesh.name = 'carnival-bunting-cords';

    const flagGeo = track(new THREE.BufferGeometry());
    flagGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          0, 0, -0.105,
          0, 0, 0.105,
          0.014, -0.34, 0,
        ]),
        3
      )
    );
    flagGeo.computeVertexNormals();
    const flagMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0.0,
        side: THREE.DoubleSide,
      })
    );
    const totalFlags = buntingStrings.reduce((sum, s) => sum + s.flagCount, 0);
    const flagMesh = new THREE.InstancedMesh(flagGeo, flagMat, totalFlags);
    flagMesh.name = 'carnival-bunting-flags';
    const flagPalette = [
      new THREE.Color(0x9c453e), // faded red
      new THREE.Color(0xdfd6c1), // faded white
      new THREE.Color(0x3a5478), // faded blue
    ];

    const evalCordPoint = (s: (typeof buntingStrings)[number], t: number, out: THREE.Vector3) => {
      const z = s.zStart + (s.zEnd - s.zStart) * t;
      const y = s.endY - 4 * s.sag * t * (1 - t);
      return out.set(s.worldX, y, z);
    };

    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const upAxis = new THREE.Vector3(0, 0, 1);
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const mat4 = new THREE.Matrix4();
    const flagDummy = new THREE.Object3D();

    let cordIdx = 0;
    let flagIdx = 0;
    buntingStrings.forEach((s, sIdx) => {
      for (let i = 0; i < cordSegsPerString; i++) {
        evalCordPoint(s, i / cordSegsPerString, p0);
        evalCordPoint(s, (i + 1) / cordSegsPerString, p1);
        mid.addVectors(p0, p1).multiplyScalar(0.5);
        dir.subVectors(p1, p0);
        const len = dir.length();
        dir.normalize();
        quat.setFromUnitVectors(upAxis, dir);
        scale.set(1, 1, len + 0.01);
        mat4.compose(mid, quat, scale);
        cordMesh.setMatrixAt(cordIdx++, mat4);
      }

      for (let f = 0; f < s.flagCount; f++) {
        const t = 0.035 + (f / Math.max(1, s.flagCount - 1)) * 0.93;
        evalCordPoint(s, t, p0);
        const spanZ = s.zEnd - s.zStart;
        const slopeDyDz = (-4 * s.sag * (1 - 2 * t)) / spanZ;
        flagDummy.position.copy(p0);
        flagDummy.rotation.set(Math.atan(slopeDyDz), 0, Math.sin(f * 1.7 + sIdx * 2.1) * 0.08);
        flagDummy.scale.set(1, 1, 1);
        flagDummy.updateMatrix();
        flagMesh.setMatrixAt(flagIdx, flagDummy.matrix);
        flagMesh.setColorAt(flagIdx, flagPalette[(f + sIdx) % flagPalette.length]);
        flagIdx += 1;
      }
    });
    cordMesh.instanceMatrix.needsUpdate = true;
    cordMesh.computeBoundingSphere();
    flagMesh.instanceMatrix.needsUpdate = true;
    if (flagMesh.instanceColor) flagMesh.instanceColor.needsUpdate = true;
    flagMesh.computeBoundingSphere();
    group.add(cordMesh, flagMesh);
  }

  // Printed Borough closure notices on ~1.2 m timber posts beside each side-street blockade (kerb-side, no colliders)
  {
    const NOTICE_TEXT =
      'BOROUGH OF OAMARU · NOTICE · This street is closed to vehicles during the Motor Carnival · By order of the Borough Council';
    let noticeTex: THREE.Texture;
    if (typeof document !== 'undefined') {
      const nCanvas = document.createElement('canvas');
      nCanvas.width = 256;
      nCanvas.height = 320;
      const nCtx = nCanvas.getContext('2d');
      if (nCtx) {
        nCtx.fillStyle = '#e8dfc7';
        nCtx.fillRect(0, 0, 256, 320);
        nCtx.strokeStyle = '#c8bca0';
        nCtx.lineWidth = 8;
        nCtx.strokeRect(4, 4, 248, 312);
        nCtx.strokeStyle = '#241d16';
        nCtx.lineWidth = 3;
        nCtx.strokeRect(14, 14, 228, 292);
        nCtx.lineWidth = 1;
        nCtx.strokeRect(20, 20, 216, 280);

        nCtx.fillStyle = '#1d1712';
        nCtx.textAlign = 'center';
        nCtx.textBaseline = 'middle';
        nCtx.font = 'bold 20px Georgia, serif';
        nCtx.fillText('BOROUGH OF OAMARU', 128, 52, 204);

        nCtx.fillRect(42, 74, 172, 2);
        nCtx.font = 'bold 26px Georgia, serif';
        nCtx.fillText('NOTICE', 128, 102, 196);
        nCtx.fillRect(68, 124, 120, 1.5);

        nCtx.font = '17px Georgia, serif';
        nCtx.fillText('This street is closed', 128, 156, 200);
        nCtx.fillText('to vehicles during', 128, 182, 200);
        nCtx.fillText('the Motor Carnival', 128, 208, 200);

        nCtx.fillRect(52, 234, 152, 1.5);
        nCtx.font = 'italic 14px Georgia, serif';
        nCtx.fillText('By order of the', 128, 258, 196);
        nCtx.font = 'bold 15px Georgia, serif';
        nCtx.fillText('Borough Council', 128, 279, 196);
      }
      const cTex = track(new THREE.CanvasTexture(nCanvas));
      cTex.colorSpace = THREE.SRGBColorSpace;
      cTex.name = 'carnival-closure-notice';
      noticeTex = cTex;
    } else {
      noticeTex = textures.posterCollage;
    }

    const noticeMat = track(
      new THREE.MeshStandardMaterial({
        map: noticeTex,
        roughness: 0.88,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );

    const kerbNoticePlacement: Record<string, { x: number; z: number; faceYaw: number }> = {
      'wharf-gate': { x: 105.5, z: -8.1, faceYaw: -Math.PI / 2 - 0.15 },
      'quay-north': { x: 87.3, z: -11.5, faceYaw: 0.15 },
      'tyne-north': { x: -31.8, z: -11.4, faceYaw: 0.15 },
      'tyne-south': { x: -16.2, z: 11.4, faceYaw: Math.PI + 0.15 },
      'tyne-wansbeck': { x: -31.7, z: 107.0, faceYaw: 0.15 },
      'thames-wansbeck': { x: -112.4, z: 107.0, faceYaw: 0.15 },
      'thames-south': { x: -95.7, z: 11.4, faceYaw: Math.PI - 0.15 },
      'itchen-east': { x: -91.5, z: -60.3, faceYaw: -Math.PI / 2 + 0.15 },
      'harbour-west': { x: -112.4, z: -8.1, faceYaw: Math.PI / 2 - 0.15 },
      'wansbeck-west': { x: -162.0, z: 110.0, faceYaw: Math.PI / 2 - 0.15 },
      'quay-summit-end': { x: 87.3, z: 206.0, faceYaw: Math.PI + 0.15 },
      'severn-summit-end': { x: -143.9, z: 206.0, faceYaw: Math.PI - 0.15 },
      'thames-north-end': { x: -112.4, z: -158.0, faceYaw: 0.15 },
      'severn-north-end': { x: -160.1, z: -158.0, faceYaw: 0.15 },
    };

    const noticeCount = SIDE_STREET_BLOCKADES.length;
    const noticePostGeo = track(new THREE.BoxGeometry(0.095, 1.26, 0.095));
    const noticeBoardGeo = track(new THREE.BoxGeometry(0.42, 0.5, 0.036));
    const noticeSheetGeo = track(new THREE.PlaneGeometry(0.36, 0.44));

    const noticePosts = new THREE.InstancedMesh(noticePostGeo, bannerPostMat, noticeCount);
    noticePosts.name = 'closure-notice-posts';
    noticePosts.castShadow = true;

    const noticeBoards = new THREE.InstancedMesh(noticeBoardGeo, bannerPostMat, noticeCount);
    noticeBoards.name = 'closure-notice-boards';
    noticeBoards.castShadow = true;

    const noticeSheets = new THREE.InstancedMesh(noticeSheetGeo, noticeMat, noticeCount);
    noticeSheets.name = 'closure-notice-sheets';
    noticeSheets.userData.noticeText = NOTICE_TEXT;

    const nDummy = new THREE.Object3D();
    SIDE_STREET_BLOCKADES.forEach((blk, idx) => {
      const placed = kerbNoticePlacement[blk.id] ?? {
        x: blk.x - (blk.width * 0.5 + 1.5) * Math.cos(blk.yaw),
        z: blk.z + (blk.width * 0.5 + 1.5) * Math.sin(blk.yaw),
        faceYaw: blk.yaw,
      };
      const groundY = getRenderedGroundHeight(placed.x, placed.z);
      const sinF = Math.sin(placed.faceYaw);
      const cosF = Math.cos(placed.faceYaw);

      // Post bottom sunk 0.06 m into ground/kerb, top stands at groundY + 1.20 m
      nDummy.position.set(placed.x, groundY + 0.57, placed.z);
      nDummy.rotation.set(0, placed.faceYaw, 0);
      nDummy.scale.set(1, 1, 1);
      nDummy.updateMatrix();
      noticePosts.setMatrixAt(idx, nDummy.matrix);

      // Backing board & printed notice sheet centered at groundY + 0.94 m
      nDummy.position.set(placed.x + sinF * 0.065, groundY + 0.94, placed.z + cosF * 0.065);
      nDummy.updateMatrix();
      noticeBoards.setMatrixAt(idx, nDummy.matrix);

      nDummy.position.set(placed.x + sinF * 0.088, groundY + 0.94, placed.z + cosF * 0.088);
      nDummy.updateMatrix();
      noticeSheets.setMatrixAt(idx, nDummy.matrix);
    });

    noticePosts.instanceMatrix.needsUpdate = true;
    noticePosts.computeBoundingSphere();
    noticeBoards.instanceMatrix.needsUpdate = true;
    noticeBoards.computeBoundingSphere();
    noticeSheets.instanceMatrix.needsUpdate = true;
    noticeSheets.computeBoundingSphere();
    group.add(noticePosts, noticeBoards, noticeSheets);
  }

  // Painted white chalk start line on macadam road
  const chalkMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf0e9d8,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const startLine = new THREE.Mesh(track(new THREE.PlaneGeometry(0.55, 13.8)), chalkMat);
  startLine.rotation.x = -Math.PI / 2;
  startLine.position.set(0, 0.09, 0);
  archGroup.add(startLine);
  group.add(archGroup);

  tagKind(group, 'street furniture');

  // Harbour railway: NZR 3 ft 6 in (1.067 m) gauge (H-007), the siding and the line onto Sumpter Wharf (U-059)
  // Drawn over the road surfaces, whose own depth offsets hid the flush rails from more than a few metres away.
  // C-158: a worn bright running surface on dark sides, and where the rail lies flush a dark bedding strip beside it
  // (RAIL_LOOK, harbourRail.ts). Dark steel alone vanished in the dark setts, so the line seemed to stop at the train.
  const railLookMat = (hex: number) =>
    track(
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: RAIL_LOOK.roughness,
        metalness: RAIL_LOOK.metalness,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
  const railHeadMat = railLookMat(RAIL_LOOK.headHex);
  const railDarkMat = railLookMat(RAIL_LOOK.darkHex);
  const tieMat = track(new THREE.MeshStandardMaterial({ color: 0x3d2f22, roughness: 0.9 }));
  const bufferRedMat = track(new THREE.MeshStandardMaterial({ color: 0x7b2c25, roughness: 0.78 }));
  const dummy = new THREE.Object3D();

  // U-059: one harbour line (src/sim/harbourRail.ts): the old siding, a curve onto the quay, street running in the
  // setts, a tight curve through the Sumpter Wharf mouth and along the wharf to a buffer stop (H-008, H-073).
  // Rails stand on sleepers and ballast on the mud siding and the verge; in the setts and the planks they lie flush.
  const isFlushRailGround = (x: number, z: number): boolean => {
    const surf = getTerrainHeightAndSurface(x, z, true).surface;
    return surf === 'cobbles' || surf === 'macadam' || surf === 'wharf' || surf === 'gravel';
  };
  const railTopAt = (x: number, z: number): number =>
    isFlushRailGround(x, z)
      ? getRenderedGroundHeight(x, z) + RAIL_LOOK.flushTop
      : getTerrainHeightAndSurface(x, z, false).height + 0.052;
  // Only the faces that show: BoxGeometry's groups are +x, -x, +y, -y, +z, -z; the underside and the ends are left out.
  const openBox = (w: number, h: number, d: number, keep: readonly number[]) => {
    const geo = track(new THREE.BoxGeometry(w, h, d));
    const idx = Array.from(geo.index!.array);
    geo.setIndex(keep.flatMap((g) => idx.slice(g * 6, g * 6 + 6)));
    geo.clearGroups();
    return geo;
  };
  /** A rail 1 m long, in two parts: the running surface on top, and the two sides. */
  const railHeadGeo = openBox(RAIL_LOOK.width, RAIL_LOOK.height, 1, [2]);
  const railSideGeo = openBox(RAIL_LOOK.width, RAIL_LOOK.height, 1, [0, 1]);
  /** The sides with the bedding strip, for where the rail lies flush in setts, macadam, gravel or planks. */
  const flushSideGeo = (() => {
    const strip = new THREE.PlaneGeometry(RAIL_LOOK.bedWidth, 1);
    strip.rotateX(-Math.PI / 2);
    // The strip lies just on the road, which is `railProud` below the running surface.
    strip.translate(0, RAIL_LOOK.height / 2 - railProud() + RAIL_LOOK.bedLift, 0);
    const merged = mergeGeometries([railSideGeo, strip], false);
    strip.dispose();
    if (!merged) throw new Error('C-158: rail sides and bedding strip could not be joined');
    return track(merged);
  })();
  const sleeperGeo = openBox(1.45, 0.04, 0.16, [2, 4, 5]);
  /** Track is drawn in stretches of about this length, so what is out of view costs nothing. */
  const TRACK_CHUNK_M = 90;
  /** Rails and sleepers along one path (harbour line, main line, the link between them). */
  const layTrack = (path: RailPath, name: string) => {
    const addInstances = (geo: THREE.BufferGeometry, mat: THREE.Material, label: string, list: { s: number; m: THREE.Matrix4 }[]) => {
      const chunks = new Map<number, THREE.Matrix4[]>();
      for (const { s, m } of list) {
        const k = Math.floor(s / TRACK_CHUNK_M);
        chunks.set(k, [...(chunks.get(k) ?? []), m]);
      }
      for (const matrices of chunks.values()) {
        const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
        matrices.forEach((m, i) => inst.setMatrixAt(i, m));
        inst.computeBoundingSphere();
        inst.receiveShadow = true;
        inst.name = label;
        group.add(inst);
      }
    };
    const railPts = path.points(1.0);
    const stepM = path.length / (railPts.length - 1);
    const railRuns: { s: number; m: THREE.Matrix4 }[] = [];
    const flushRuns: { s: number; m: THREE.Matrix4 }[] = [];
    [-NZR_HALF_GAUGE, NZR_HALF_GAUGE].forEach((offset) => {
      // Each rail is offset along its own normal so the two stay 1.067 m apart through the curves.
      const nodes = railPts.map((p) => {
        const x = p.x - p.tz * offset;
        const z = p.z + p.tx * offset;
        return new THREE.Vector3(x, railTopAt(x, z), z);
      });
      for (let i = 0; i < nodes.length - 1; ) {
        // One piece runs as far as it stays within 5 mm of every point of the track (8 m at most).
        const a = nodes[i];
        let j = i + 1;
        for (let k = i + 2; k < nodes.length && k <= i + 8; k++) {
          const line = new THREE.Line3(a, nodes[k]);
          const near = new THREE.Vector3();
          const fits = nodes.slice(i + 1, k).every((n) => line.closestPointToPoint(n, true, near).distanceTo(n) < 0.005);
          if (!fits) break;
          j = k;
        }
        const b = nodes[j];
        const flat = Math.hypot(b.x - a.x, b.z - a.z);
        if (flat > 0.05) {
          dummy.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 - RAIL_LOOK.drop, (a.z + b.z) * 0.5);
          dummy.rotation.order = 'YXZ';
          dummy.rotation.set(-Math.atan2(b.y - a.y, flat), Math.atan2(b.x - a.x, b.z - a.z), 0);
          dummy.scale.set(1, 1, a.distanceTo(b) + 0.04);
          dummy.updateMatrix();
          // Flush only when both ends lie in a road: a piece that climbs onto the verge would lift its bedding off the ground.
          const flush = isFlushRailGround(a.x, a.z) && isFlushRailGround(b.x, b.z);
          (flush ? flushRuns : railRuns).push({ s: i * stepM, m: dummy.matrix.clone() });
        }
        i = j;
      }
    });
    dummy.rotation.order = 'XYZ';
    dummy.scale.set(1, 1, 1);
    addInstances(railHeadGeo, railHeadMat, name, [...railRuns, ...flushRuns]);
    addInstances(railSideGeo, railDarkMat, `${name}-sides`, railRuns);
    addInstances(flushSideGeo, railDarkMat, `${name}-flush`, flushRuns);
    // Sleepers only where they show (siding and verge), every 1.6 m across the track.
    const sleepers: { s: number; m: THREE.Matrix4 }[] = [];
    for (let sl = 0.8; sl < path.length; sl += 1.6) {
      const p = path.at(sl);
      if (isFlushRailGround(p.x, p.z)) continue;
      dummy.position.set(p.x, getTerrainHeightAndSurface(p.x, p.z, false).height + 0.025, p.z);
      dummy.rotation.set(0, Math.atan2(p.tx, p.tz), 0);
      dummy.updateMatrix();
      sleepers.push({ s: sl, m: dummy.matrix.clone() });
    }
    addInstances(sleeperGeo, tieMat, `${name}-sleepers`, sleepers);
  };
  layTrack(makeRailPath(HARBOUR_RAIL_SEGMENTS), 'harbour-rails');
  // C-026: the main line through the town and the harbour line's junction with it (src/sim/railway.ts).
  layTrack(MAIN_LINE, 'main-line-rails');
  layTrack(HARBOUR_LINK, 'harbour-link-rails');
  // C-026: worn planks between and beside the rails across each carriageway. A flush rail is thinner than a pixel from
  // a driver's seat 15 m off, so the planks are what shows a level crossing (their form is assumed, not sourced).
  const PLANK_LEN = 2.5;
  const PLANK_ROWS = [-0.94, -0.72, -0.34, -0.115, 0.115, 0.34, 0.72, 0.94];
  const plankMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const planks: THREE.Matrix4[] = [];
  LEVEL_CROSSING_ROADS.forEach(({ x: roadX, carriagewayHalf }) => {
    const count = Math.round((carriagewayHalf * 2) / PLANK_LEN);
    const len = (carriagewayHalf * 2) / count;
    PLANK_ROWS.forEach((row) => {
      for (let i = 0; i < count; i++) {
        const x = roadX - carriagewayHalf + (i + 0.5) * len;
        const z = MAIN_LINE_Z + row;
        const yA = getRenderedGroundHeight(x - len * 0.49, z);
        const yB = getRenderedGroundHeight(x + len * 0.49, z);
        dummy.position.set(x, (yA + yB) * 0.5 + 0.008 - 0.02, z);
        dummy.rotation.set(0, 0, Math.atan2(yB - yA, len * 0.98));
        dummy.scale.set(len - 0.015, 1, 1);
        dummy.updateMatrix();
        planks.push(dummy.matrix.clone());
      }
    });
  });
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
  const deck = new THREE.InstancedMesh(openBox(1, 0.04, 0.2, [2]), plankMat, planks.length);
  const plankTone = new THREE.Color();
  planks.forEach((m, i) => {
    deck.setMatrixAt(i, m);
    // Each plank a little lighter or darker than the next, the same on every run.
    deck.setColorAt(i, plankTone.setHex(0x64523d).multiplyScalar(0.8 + ((i * 37) % 11) * 0.04));
  });
  deck.computeBoundingSphere();
  deck.receiveShadow = true;
  deck.name = 'level-crossing-planks';
  group.add(deck);

  const hutPl = sampleFootprintGround(KEEPER_HUT.x, KEEPER_HUT.z, 1.9, 1.9, 0, 0.2);
  const keeperHut = buildKeeperHut(track);
  keeperHut.position.set(KEEPER_HUT.x, hutPl.floorY, KEEPER_HUT.z);
  group.add(keeperHut);
  worldFootprintEntries.push({
    id: 'crossing-keeper-hut',
    title: "Crossing keeper's hut",
    kind: 'structure',
    x: KEEPER_HUT.x,
    z: KEEPER_HUT.z,
    width: 1.9,
    depth: 1.9,
    yaw: 0,
    group: keeperHut,
  });

  // C-065: the Troopers' Memorial in the middle of Thames Street.
  const memorial = new THREE.Group();
  memorial.name = TROOPERS_MEMORIAL.id;
  memorial.userData.kind = 'street furniture';
  const memorialParts = buildTroopersMemorial(track);
  memorial.add(memorialParts.stone, memorialParts.lion);
  const memorialPl = sampleFootprintGround(TROOPERS_MEMORIAL.x, TROOPERS_MEMORIAL.z, TROOPERS_MEMORIAL.half * 2, TROOPERS_MEMORIAL.half * 2, 0, 0.2);
  memorial.position.set(TROOPERS_MEMORIAL.x, memorialPl.floorY, TROOPERS_MEMORIAL.z);
  group.add(memorial);
  worldFootprintEntries.push({
    id: TROOPERS_MEMORIAL.id,
    title: "Troopers' Memorial",
    kind: 'structure',
    x: TROOPERS_MEMORIAL.x,
    z: TROOPERS_MEMORIAL.z,
    width: TROOPERS_MEMORIAL.half * 2,
    depth: TROOPERS_MEMORIAL.half * 2,
    yaw: 0,
    group: memorial,
  });

  // Heavy bolted timber buffer stops at both ends of the line (no dead-end rails): the siding's west end and
  // near the seaward end of Sumpter Wharf.
  [
    { bx: SIDING_BUFFER_X, bz: HARBOUR_SIDING_Z, dir: 1, id: 'siding-buffer-west', title: 'Siding Buffer Stop West' },
    { bx: WHARF_BUFFER_X, bz: WHARF_TRACK_Z, dir: -1, id: 'wharf-buffer-east', title: 'Sumpter Wharf Buffer Stop' },
  ].forEach(({ bx, bz, dir, id, title }) => {
    const stopPl = sampleFootprintGround(bx, bz, 0.95, 1.45, 0, 0.35);
    const by = stopPl.floorY;
    const stopBotLocal = stopPl.minGroundY - 0.35 - by;
    const stopGrp = new THREE.Group();
    stopGrp.position.set(bx, by, bz);
    const sillH = 0.06 - stopBotLocal;
    const sleeperSill = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, sillH, 1.45)), tieMat);
    sleeperSill.position.set(-dir * 0.12, stopBotLocal + sillH * 0.5, 0);
    sleeperSill.receiveShadow = true;
    stopGrp.add(sleeperSill);
    [-0.56, 0.56].forEach((sz) => {
      const postH = 0.96 - stopBotLocal;
      const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, postH, 0.18)), tieMat);
      post.position.set(0, stopBotLocal + postH * 0.5, sz);
      post.castShadow = true;
      const brace = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.92 - stopBotLocal, 0.14)), tieMat);
      brace.position.set(-dir * 0.36, 0.36 + stopBotLocal * 0.3, sz);
      brace.rotation.z = dir * 0.62;
      stopGrp.add(post, brace);
    });
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.30, 1.72)), bufferRedMat);
    beam.position.set(dir * 0.08, 0.78, 0);
    beam.castShadow = true;
    const whiteStripe = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.24, 0.08, 1.54)),
      track(new THREE.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.8 }))
    );
    whiteStripe.position.set(dir * 0.08, 0.78, 0);
    stopGrp.add(beam, whiteStripe);
    group.add(stopGrp);
    worldFootprintEntries.push({
      id,
      title,
      kind: 'structure',
      x: bx - dir * 0.12,
      z: bz,
      width: 0.88,
      depth: 1.38,
      yaw: 0,
      group: stopGrp,
    });
  });

  // Street tramway omitted: Oamaru had no urban passenger tramway or public electricity in 1914 (HISTORY.md H-001/H-003).

  // The harbour train (src/sim/railStock.ts): an NZR F class 0-6-0 saddle tank and three L class high-side wagons
  // (wool, grain, coal), generated by Blender from tools/assets/specs (HISTORY.md H-019, H-080..H-082; A-020).
  // Each vehicle is its own group following the line, so the train bends through the curves. Local +Z is the
  // direction of travel towards the wharf end. The primitive versions below stay as the fallback (mountModel).
  const locoIronMat = track(new THREE.MeshStandardMaterial({ color: 0x1d1e20, roughness: 0.45, metalness: 0.65 }));
  const locoCabMat = track(new THREE.MeshStandardMaterial({ color: 0x26382b, roughness: 0.55, metalness: 0.25 }));
  const locoBrassMat = track(new THREE.MeshStandardMaterial({ color: 0xd4a448, roughness: 0.24, metalness: 0.9 }));
  const locoCoalMat = track(new THREE.MeshStandardMaterial({ color: 0x171718, roughness: 0.95 }));
  const steamPuffMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf1f4f7, roughness: 0.95, transparent: true, opacity: 0.68, depthWrite: false })
  );
  const locoWheelGeo = track(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 12));
  locoWheelGeo.rotateX(Math.PI / 2);

  /** Old primitive engine (fallback), built with +X forward and turned to +Z. */
  const buildFallbackLoco = (): THREE.Object3D => {
    const g = new THREE.Group();
    const boiler = new THREE.Mesh(track(new THREE.CylinderGeometry(0.68, 0.68, 3.2, 14)), locoIronMat);
    boiler.rotation.z = Math.PI / 2;
    boiler.position.set(0.65, 1.52, 0);
    const smokebox = new THREE.Mesh(track(new THREE.CylinderGeometry(0.71, 0.71, 0.72, 14)), locoIronMat);
    smokebox.rotation.z = Math.PI / 2;
    smokebox.position.set(2.35, 1.52, 0);
    const stack = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.14, 1.05, 10)), locoIronMat);
    stack.position.set(2.35, 2.48, 0);
    const dome = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 12, 10)), locoBrassMat);
    dome.position.set(0.85, 2.25, 0);
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(5.1, 0.28, 1.48)), locoIronMat);
    frame.position.set(0.35, 0.68, 0);
    const cab = new THREE.Mesh(track(new THREE.BoxGeometry(1.65, 1.85, 1.56)), locoCabMat);
    cab.position.set(-1.32, 1.72, 0);
    const cabRoof = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.12, 1.72)), locoIronMat);
    cabRoof.position.set(-1.32, 2.68, 0);
    g.add(boiler, smokebox, stack, dome, frame, cab, cabRoof);
    [-1.6, 0.15, 1.55].forEach((wx) =>
      [-NZR_HALF_GAUGE, NZR_HALF_GAUGE].forEach((wz) => {
        const w = new THREE.Mesh(locoWheelGeo, locoIronMat);
        w.position.set(wx, 0.36, wz);
        g.add(w);
      })
    );
    g.rotation.y = -Math.PI / 2;
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    return g;
  };
  /** Old primitive wagon (fallback): a timber box with a coal top. */
  const buildFallbackWagon = (): THREE.Object3D => {
    const g = new THREE.Group();
    const wagon = new THREE.Mesh(track(new THREE.BoxGeometry(1.48, 0.88, 4.4)), tieMat);
    wagon.position.set(0, 1.02, 0);
    wagon.castShadow = true;
    const top = new THREE.Mesh(track(new THREE.BoxGeometry(1.25, 0.35, 4.0)), locoCoalMat);
    top.position.set(0, 1.52, 0);
    g.add(wagon, top);
    [-1.37, 1.37].forEach((wz) =>
      [-NZR_HALF_GAUGE, NZR_HALF_GAUGE].forEach((wx) => {
        const w = new THREE.Mesh(locoWheelGeo, locoIronMat);
        w.rotation.y = Math.PI / 2;
        w.position.set(wx, 0.36, wz);
        g.add(w);
      })
    );
    return g;
  };

  const buildTrain = () => SHUNTER_CONSIST.map((spec, i) => {
    const vGroup = new THREE.Group();
    vGroup.name = `rail:${spec.id}`;
    const vehicle = {
      spec,
      group: vGroup,
      offset: SHUNTER_OFFSETS[i],
      pose: { x: 0, z: 0, tx: 1, tz: 0 },
      rig: null as RailVehicleRig | null,
    };
    mountModel(vGroup, spec.id, [i === 0 ? buildFallbackLoco() : buildFallbackWagon()], (model) => {
      vehicle.rig = findRailRig(model);
      poseRailRig(vehicle.rig, currentTrainS / spec.wheelRadius);
    });
    group.add(vGroup);
    return vehicle;
  });
  const trainVehicles = buildTrain();
  // C-026: goods trains and yard trips on the main line use the same engine class and wagons.
  const mainTrain = buildTrain();
  mainTrain.forEach((v) => (v.group.visible = false));
  const trainGroup = trainVehicles[0].group;
  const trainPose = trainVehicles[0].pose;

  // Rising steam puffs above the chimney (engine model: chimney at z 2.5, top 3.45 m).
  const steamPuffs: THREE.Mesh[] = [];
  const puffGeo = track(new THREE.SphereGeometry(0.24, 8, 6));
  for (let p = 0; p < 7; p++) {
    for (const engine of [trainGroup, mainTrain[0].group]) {
      const puff = new THREE.Mesh(puffGeo, steamPuffMat);
      puff.position.set(0, 3.6 + p * 0.55, 2.5);
      engine.add(puff);
      steamPuffs.push(puff);
    }
  }
  let trainRace = false;
  /** QA only (placeShunter): shifts the shunter's clock; 0 in play. */
  let trainClockOffset = 0;
  let lastElapsed = 0;
  let currentTrainS = shunterArcLength(0, false);
  let trainSpeed = 0;
  const placeOnRail = (g: THREE.Group, s: number, out: { x: number; z: number; tx: number; tz: number }) => {
    const p = harbourRailAt(s);
    out.x = p.x;
    out.z = p.z;
    out.tx = p.tx;
    out.tz = p.tz;
    // Flanges below the rail top: the model's origin is RAIL_FLANGE_DEPTH under it (rail top = railTopAt + 0.006).
    g.position.set(p.x, railTopAt(p.x, p.z) + 0.006 - RAIL_FLANGE_DEPTH, p.z);
    // Local +Z (smokebox forward) along the tangent.
    g.rotation.set(0, Math.atan2(p.tx, p.tz), 0);
  };
  const placeTrain = () => {
    for (const v of trainVehicles) {
      placeOnRail(v.group, currentTrainS - v.offset, v.pose);
      if (v.rig) poseRailRig(v.rig, currentTrainS / v.spec.wheelRadius);
    }
  };
  placeTrain();

  tagKind(group, 'railway');

  // ---------------------------------------------------------------------------
  // 3. Harbour Seawall, Sumpter Wharf & Union Company Coastal Steamer
  // ---------------------------------------------------------------------------
  const limestoneMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.limestone,
      bumpMap: textures.limestoneBump,
      bumpScale: 0.045,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const weatheredLimestoneMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.limestoneWeathered,
      bumpMap: textures.limestoneBump,
      bumpScale: 0.065,
      roughness: 0.94,
      metalness: 0.01,
    })
  );
  const rusticatedMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.limestoneRusticated,
      bumpMap: textures.limestoneRusticatedBump,
      bumpScale: 0.065,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const polychromeMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.polychromeStone,
      bumpMap: textures.limestoneBump,
      bumpScale: 0.045,
      roughness: 0.85,
      metalness: 0.04,
    })
  );
  const trimStoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6dbc4,
      roughness: 0.78,
      metalness: 0.03,
    })
  );
  // H-031 / A-010: Cream, dark cream, and fawn limewash/render over ashlar mortar & stone grain
  const creamRenderMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.limestone,
      bumpMap: textures.limestoneBump,
      bumpScale: 0.035,
      color: 0xfbf2da,
      roughness: 0.88,
      metalness: 0.01,
    })
  );
  const darkCreamRenderMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.limestone,
      bumpMap: textures.limestoneBump,
      bumpScale: 0.035,
      color: 0xe6d4af,
      roughness: 0.9,
      metalness: 0.01,
    })
  );
  const fawnRenderMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.limestoneWeathered,
      bumpMap: textures.limestoneBump,
      bumpScale: 0.04,
      color: 0xd9be95,
      roughness: 0.92,
      metalness: 0.01,
    })
  );

  // U-058: two lengths of seawall, one either side of the Sumpter Wharf mouth, so Harbour St runs onto the deck level.
  HARBOUR_PROMENADE_SEGMENTS.forEach((seg, segIdx) => {
    const seawall = new THREE.Mesh(
      track(
        new THREE.BoxGeometry(
          HARBOUR_PROMENADE_SPEC.xMax - HARBOUR_PROMENADE_SPEC.xMin,
          HARBOUR_PROMENADE_SPEC.thickness,
          seg.zMax - seg.zMin
        )
      ),
      rusticatedMat
    );
    seawall.position.set(
      (HARBOUR_PROMENADE_SPEC.xMin + HARBOUR_PROMENADE_SPEC.xMax) * 0.5,
      HARBOUR_PROMENADE_SPEC.topY - HARBOUR_PROMENADE_SPEC.thickness * 0.5,
      (seg.zMin + seg.zMax) * 0.5
    );
    seawall.receiveShadow = true;
    seawall.name = segIdx === 0 ? 'harbour-seawall-north' : 'harbour-seawall-south';
    seawall.userData.surfaceLabel = 'harbour-promenade';
    group.add(seawall);
    walkableMeshes.push(seawall);
  });

  // Oamaru Breakwater Stone Mole jutting eastward from South Quay to shelter the harbour basin
  const breakwaterGroup = new THREE.Group();
  breakwaterGroup.position.set(155.5, -0.35, 91);
  breakwaterGroup.rotation.y = Math.atan2(101, -70);
  const moleBase = new THREE.Mesh(track(new THREE.BoxGeometry(9.6, 3.6, 124)), rusticatedMat);
  moleBase.receiveShadow = true;
  moleBase.castShadow = true;
  const moleDeck = new THREE.Mesh(track(new THREE.BoxGeometry(8.2, 0.4, 124)), trimStoneMat);
  moleDeck.position.y = 1.9;
  const moleParapet = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.9, 124)), limestoneMat);
  moleParapet.position.set(-3.4, 2.4, 0);
  const moleTip = new THREE.Mesh(track(new THREE.CylinderGeometry(5.4, 6.2, 4.2, 12)), rusticatedMat);
  moleTip.position.set(0, 0.1, 62);
  const moleBeaconPost = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.25, 4.6, 8)), trimStoneMat);
  moleBeaconPost.position.set(0, 4.4, 62);
  const moleBeaconMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xff9a2e, emissiveIntensity: 0.4, roughness: 0.25 })
  );
  const moleBeaconLight = new THREE.Mesh(track(new THREE.SphereGeometry(0.42, 10, 8)), moleBeaconMat);
  moleBeaconLight.position.set(0, 6.8, 62);
  breakwaterGroup.add(moleBase, moleDeck, moleParapet, moleTip, moleBeaconPost, moleBeaconLight);
  const bollardGeo = track(new THREE.CylinderGeometry(0.24, 0.3, 0.75, 8));
  const bollardMat = track(new THREE.MeshStandardMaterial({ color: 0x222426, roughness: 0.6, metalness: 0.65 }));
  for (let bz = -48; bz <= 48; bz += 18) {
    const bol = new THREE.Mesh(bollardGeo, bollardMat);
    bol.position.set(2.8, 2.35, bz);
    breakwaterGroup.add(bol);
  }
  group.add(breakwaterGroup);

  const wharfMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.wharfTimber,
      roughness: 0.84,
      metalness: 0.04,
    })
  );
  applySnowMixShader(wharfMat, 0.72, 0xe2e9f0);
  const wharfDeck = new THREE.Mesh(
    track(
      new THREE.BoxGeometry(
        WHARF_DECK_SPEC.xMax - WHARF_DECK_SPEC.xMin,
        WHARF_DECK_SPEC.thickness,
        WHARF_DECK_SPEC.zMax - WHARF_DECK_SPEC.zMin
      )
    ),
    wharfMat
  );
  wharfDeck.position.set(
    (WHARF_DECK_SPEC.xMin + WHARF_DECK_SPEC.xMax) * 0.5,
    WHARF_DECK_SPEC.topY - WHARF_DECK_SPEC.thickness * 0.5,
    (WHARF_DECK_SPEC.zMin + WHARF_DECK_SPEC.zMax) * 0.5
  );
  wharfDeck.receiveShadow = true;
  wharfDeck.castShadow = true;
  wharfDeck.userData.surfaceLabel = 'wharf';
  group.add(wharfDeck);
  walkableMeshes.push(wharfDeck);

  const pilingGeo = track(new THREE.CylinderGeometry(0.22, 0.24, 4.2, 10));
  const pilingMat = track(new THREE.MeshStandardMaterial({ color: 0x3a2e22, roughness: 0.9 }));
  const pilings = new THREE.InstancedMesh(pilingGeo, pilingMat, 22);
  let pIdx = 0;
  for (let px = 110; px <= 165; px += 5.5) {
    [-6.6, 6.6].forEach((pz) => {
      if (pIdx < 22) {
        dummy.position.set(px, -0.8, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        pilings.setMatrixAt(pIdx++, dummy.matrix);
      }
    });
  }
  pilings.computeBoundingSphere();
  group.add(pilings);

  const shipGroup = new THREE.Group();
  // 13 Dec playtest: moored alongside the south face of Sumpter Wharf (deck edge z -7.2, hull half-beam 4.48,
  // fenders between) instead of riding 6.8 m off it; mooring lines are added once the hull is built.
  // Placement and the solid midbody live in MOORED_STEAMER_SPEC (terrain.ts), shared with the car's collider (U-031).
  const SHIP_Z = MOORED_STEAMER_SPEC.z;
  shipGroup.position.set(MOORED_STEAMER_SPEC.x, MOORED_STEAMER_SPEC.y, SHIP_Z);
  const hullMat = track(new THREE.MeshStandardMaterial({ color: 0x1d2227, roughness: 0.62, metalness: 0.28 }));
  const redOxide = track(new THREE.MeshStandardMaterial({ color: 0x6f2620, roughness: 0.72 }));
  const whiteDeck = track(new THREE.MeshStandardMaterial({ color: 0xe3ddd0, roughness: 0.75 }));
  const deckWoodMat = track(new THREE.MeshStandardMaterial({ map: textures.wharfTimber, color: 0xc2ab87, roughness: 0.85 }));
  const tarpMat = track(new THREE.MeshStandardMaterial({ color: 0x4f5646, roughness: 0.92 }));
  const funnelOchreMat = track(new THREE.MeshStandardMaterial({ color: 0xc96528, roughness: 0.52, metalness: 0.22 }));
  const funnelBlackMat = track(new THREE.MeshStandardMaterial({ color: 0x181a1d, roughness: 0.65, metalness: 0.2 }));
  const shipBrassMat = track(new THREE.MeshStandardMaterial({ color: 0xd4ad52, roughness: 0.3, metalness: 0.86 }));
  const wheelhouseGlassMat = track(
    new THREE.MeshStandardMaterial({ color: 0x223442, roughness: 0.16, metalness: 0.55 })
  );
  const mastTimberMat = track(new THREE.MeshStandardMaterial({ color: 0xc8a97e, roughness: 0.78 }));

  // Sculpted 1914 coastal steamer planform: counter stern (-21.5) to flared bow (+23.5)
  const makeHullShape = (halfBeam: number, sternX: number, bowX: number) => {
    const s = new THREE.Shape();
    s.moveTo(sternX, -halfBeam * 0.42);
    s.bezierCurveTo(sternX - 0.6, -halfBeam * 0.92, -13, -halfBeam, -8, -halfBeam);
    s.lineTo(7, -halfBeam);
    s.bezierCurveTo(14.5, -halfBeam * 0.95, 19.5, -halfBeam * 0.48, bowX, 0);
    s.bezierCurveTo(19.5, halfBeam * 0.48, 14.5, halfBeam * 0.95, 7, halfBeam);
    s.lineTo(-8, halfBeam);
    s.bezierCurveTo(-13, halfBeam, sternX - 0.6, halfBeam * 0.92, sternX, halfBeam * 0.42);
    s.closePath();
    return s;
  };

  const lowerHullGeo = track(
    new THREE.ExtrudeGeometry(makeHullShape(4.25, -21.2, 22.8), {
      depth: 1.25,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.14,
      bevelSegments: 2,
      curveSegments: 16,
    })
  );
  lowerHullGeo.rotateX(Math.PI / 2);
  const lowerHull = new THREE.Mesh(lowerHullGeo, redOxide);
  lowerHull.position.y = 0.95;

  const upperHullGeo = track(
    new THREE.ExtrudeGeometry(makeHullShape(4.4, -21.4, 23.6), {
      depth: 2.25,
      bevelEnabled: true,
      bevelThickness: 0.16,
      bevelSize: 0.12,
      bevelSegments: 2,
      curveSegments: 16,
    })
  );
  upperHullGeo.rotateX(Math.PI / 2);
  const upperHull = new THREE.Mesh(upperHullGeo, hullMat);
  upperHull.position.y = 3.22;
  upperHull.castShadow = true;
  upperHull.receiveShadow = true;

  // White sheer rubbing strake & timber main deck inlay
  const sheerGeo = track(
    new THREE.ExtrudeGeometry(makeHullShape(4.48, -21.45, 23.7), {
      depth: 0.16,
      bevelEnabled: false,
      curveSegments: 16,
    })
  );
  sheerGeo.rotateX(Math.PI / 2);
  const sheerBand = new THREE.Mesh(sheerGeo, whiteDeck);
  sheerBand.position.y = 3.16;

  const deckGeo = track(
    new THREE.ExtrudeGeometry(makeHullShape(4.1, -20.8, 22.7), {
      depth: 0.08,
      bevelEnabled: false,
      curveSegments: 16,
    })
  );
  deckGeo.rotateX(Math.PI / 2);
  const mainDeck = new THREE.Mesh(deckGeo, deckWoodMat);
  mainDeck.position.y = 3.38;
  mainDeck.receiveShadow = true;

  // Raised Forecastle (bow) & Poop Deck (stern)
  const fcastleShape = new THREE.Shape();
  fcastleShape.moveTo(14.0, -3.55);
  fcastleShape.bezierCurveTo(17.5, -3.1, 20.6, -1.7, 23.6, 0);
  fcastleShape.bezierCurveTo(20.6, 1.7, 17.5, 3.1, 14.0, 3.55);
  fcastleShape.closePath();
  const fcastleGeo = track(
    new THREE.ExtrudeGeometry(fcastleShape, { depth: 0.92, bevelEnabled: false, curveSegments: 12 })
  );
  fcastleGeo.rotateX(Math.PI / 2);
  const forecastle = new THREE.Mesh(fcastleGeo, hullMat);
  forecastle.position.y = 4.18;
  forecastle.castShadow = true;
  const fcastleDeck = new THREE.Mesh(fcastleGeo, deckWoodMat);
  fcastleDeck.scale.set(0.98, 0.08, 0.94);
  fcastleDeck.position.y = 4.24;

  const poopShape = new THREE.Shape();
  poopShape.moveTo(-21.3, -1.9);
  poopShape.bezierCurveTo(-21.5, -3.7, -17.5, -4.15, -14.2, -4.15);
  poopShape.lineTo(-14.2, 4.15);
  poopShape.bezierCurveTo(-17.5, 4.15, -21.5, 3.7, -21.3, 1.9);
  poopShape.closePath();
  const poopGeo = track(new THREE.ExtrudeGeometry(poopShape, { depth: 0.78, bevelEnabled: false, curveSegments: 10 }));
  poopGeo.rotateX(Math.PI / 2);
  const poopDeck = new THREE.Mesh(poopGeo, hullMat);
  poopDeck.position.y = 4.02;
  const poopTop = new THREE.Mesh(poopGeo, deckWoodMat);
  poopTop.scale.set(0.98, 0.08, 0.95);
  poopTop.position.y = 4.08;
  shipGroup.add(lowerHull, upperHull, sheerBand, mainDeck, forecastle, fcastleDeck, poopDeck, poopTop);

  // Twin bow anchors & hawsepipes
  [-1, 1].forEach((side) => {
    const hawse = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.06, 6, 12)), shipBrassMat);
    hawse.position.set(19.6, 3.05, side * 2.15);
    hawse.rotation.y = side * 0.45;
    const anchorShank = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.07, 1.25, 6)), funnelBlackMat);
    anchorShank.position.set(19.6, 2.32, side * 2.24);
    anchorShank.rotation.z = -0.18;
    const anchorCrown = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.28, 0.72)), funnelBlackMat);
    anchorCrown.position.set(19.5, 1.75, side * 2.24);
    anchorCrown.rotation.y = Math.PI / 2;
    shipGroup.add(hawse, anchorShank, anchorCrown);
  });

  // Brass-rimmed Hull Portholes along midships & saloon
  const portRingGeo = track(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12));
  portRingGeo.rotateX(Math.PI / 2);
  const portGlassGeo = track(new THREE.CircleGeometry(0.16, 10));
  [-1, 1].forEach((side) => {
    for (let px = -11; px <= 9; px += 2.5) {
      const zFace = side * 4.42;
      const ring = new THREE.Mesh(portRingGeo, shipBrassMat);
      ring.position.set(px, 2.45, zFace);
      const glass = new THREE.Mesh(portGlassGeo, wheelhouseGlassMat);
      glass.position.set(px, 2.45, zFace + side * 0.045);
      if (side < 0) glass.rotation.y = Math.PI;
      shipGroup.add(ring, glass);
    }
  });

  // Gunwale rails & stanchions
  const railGeo = track(new THREE.BoxGeometry(27.5, 0.07, 0.08));
  [-3.95, 3.95].forEach((rz) => {
    const topRail = new THREE.Mesh(railGeo, whiteDeck);
    topRail.position.set(-0.2, 4.18, rz);
    const midRail = new THREE.Mesh(railGeo, whiteDeck);
    midRail.position.set(-0.2, 3.82, rz);
    shipGroup.add(topRail, midRail);
    for (let sx = -13.5; sx <= 13.5; sx += 2.7) {
      const stanchion = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.04, 0.85, 6)), whiteDeck);
      stanchion.position.set(sx, 3.78, rz);
      shipGroup.add(stanchion);
    }
  });

  // Fore & Aft Cargo Hatch Coamings, Tarpaulins & Steam Winches
  [7.8, -10.4].forEach((hx) => {
    const coaming = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 0.72, 3.8)), hullMat);
    coaming.position.set(hx, 3.72, 0);
    coaming.castShadow = true;
    const tarp = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 0.24, 3.6)), tarpMat);
    tarp.position.set(hx, 4.16, 0);
    const winchBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.75, 1.8)), funnelBlackMat);
    winchBase.position.set(hx + (hx > 0 ? 3.2 : -2.9), 3.75, 0);
    const winchDrum = new THREE.Mesh(track(new THREE.CylinderGeometry(0.3, 0.3, 1.5, 10)), funnelBlackMat);
    winchDrum.rotation.x = Math.PI / 2;
    winchDrum.position.set(hx + (hx > 0 ? 3.2 : -2.9), 4.12, 0);
    shipGroup.add(coaming, tarp, winchBase, winchDrum);
  });

  // Two-Tier Midships Saloon Deckhouse, Bridge Wings & Glazed Wheelhouse
  const saloon = new THREE.Mesh(track(new THREE.BoxGeometry(11.4, 2.3, 6.2)), whiteDeck);
  saloon.position.set(-2.0, 4.48, 0);
  saloon.castShadow = true;
  const boatDeck = new THREE.Mesh(track(new THREE.BoxGeometry(12.2, 0.2, 7.6)), deckWoodMat);
  boatDeck.position.set(-2.0, 5.72, 0);
  boatDeck.castShadow = true;
  const bridgeWing = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 1.1, 8.6)), whiteDeck);
  bridgeWing.position.set(0.6, 6.32, 0);
  const wheelhouse = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 2.05, 5.2)), whiteDeck);
  wheelhouse.position.set(0.2, 6.82, 0);
  wheelhouse.castShadow = true;
  const wheelhouseRoof = new THREE.Mesh(track(new THREE.BoxGeometry(4.9, 0.18, 5.7)), whiteDeck);
  wheelhouseRoof.position.set(0.2, 7.9, 0);
  // Dark glazed wheelhouse windows (front & sides)
  const frontWinStrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.72, 4.3)), wheelhouseGlassMat);
  frontWinStrip.position.set(2.42, 7.05, 0);
  [-2.62, 2.62].forEach((wz) => {
    const sideWin = new THREE.Mesh(track(new THREE.BoxGeometry(3.5, 0.68, 0.12)), wheelhouseGlassMat);
    sideWin.position.set(0.2, 7.05, wz);
    shipGroup.add(sideWin);
  });
  // Saloon cabin windows along boat deck sides
  [-3.12, 3.12].forEach((sz) => {
    for (let wx = -6.2; wx <= 2.2; wx += 1.65) {
      const cabWin = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.8, 0.08)), wheelhouseGlassMat);
      cabWin.position.set(wx, 4.75, sz);
      shipGroup.add(cabWin);
    }
  });
  // Port (red) & Starboard (green) navigation lamps on bridge wings
  const portLight = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.32, 0.36, 0.28)),
    track(new THREE.MeshStandardMaterial({ color: 0xb8221e, emissive: 0x7a1210, emissiveIntensity: 0.45 }))
  );
  portLight.position.set(1.5, 6.9, -4.25);
  const stbdLight = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.32, 0.36, 0.28)),
    track(new THREE.MeshStandardMaterial({ color: 0x1e8a42, emissive: 0x125a2a, emissiveIntensity: 0.45 }))
  );
  stbdLight.position.set(1.5, 6.9, 4.25);
  shipGroup.add(saloon, boatDeck, bridgeWing, wheelhouse, wheelhouseRoof, frontWinStrip, portLight, stbdLight);

  // Two Clinker White Lifeboats in Curved Steel Davits
  const lifeboatGeo = track(new THREE.CylinderGeometry(0.45, 0.32, 4.2, 10));
  lifeboatGeo.rotateZ(Math.PI / 2);
  lifeboatGeo.scale(1, 0.72, 1.35);
  [-3.45, 3.45].forEach((lz) => {
    const boat = new THREE.Mesh(lifeboatGeo, whiteDeck);
    boat.position.set(-4.2, 6.32, lz);
    boat.castShadow = true;
    const boatCover = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.14, 1.05)), tarpMat);
    boatCover.position.set(-4.2, 6.56, lz);
    shipGroup.add(boat, boatCover);
    [-5.7, -2.7].forEach((dx) => {
      const davit = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.075, 1.55, 7)), whiteDeck);
      davit.position.set(dx, 6.45, lz + (lz > 0 ? 0.42 : -0.42));
      davit.rotation.x = lz > 0 ? -0.24 : 0.24;
      shipGroup.add(davit);
    });
  });

  // Raked Union-Steam Ochre & Black-Banded Funnel + Brass Steam Whistle Pipe
  const funnelGroup = new THREE.Group();
  funnelGroup.position.set(-3.5, 5.8, 0);
  funnelGroup.rotation.z = -0.11;
  const funnelLower = new THREE.Mesh(track(new THREE.CylinderGeometry(0.88, 0.98, 3.85, 18)), funnelOchreMat);
  funnelLower.position.y = 1.92;
  funnelLower.castShadow = true;
  const funnelTopBand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.84, 0.88, 1.45, 18)), funnelBlackMat);
  funnelTopBand.position.y = 4.55;
  const whistlePipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 4.9, 8)), shipBrassMat);
  whistlePipe.position.set(0.92, 2.45, 0);
  funnelGroup.add(funnelLower, funnelTopBand, whistlePipe);
  shipGroup.add(funnelGroup);

  // Foremast & Mainmast with Crosstrees, Derrick Booms & Standing Rigging
  const foreMast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.24, 13.8, 10)), mastTimberMat);
  foreMast.position.set(12.2, 10.2, 0);
  foreMast.rotation.z = -0.04;
  foreMast.castShadow = true;
  const foreCrosstree = new THREE.Mesh(track(new THREE.BoxGeometry(0.2, 0.16, 2.6)), whiteDeck);
  foreCrosstree.position.set(12.42, 13.5, 0);
  const foreDerrick = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.11, 7.6, 8)), mastTimberMat);
  foreDerrick.position.set(9.4, 7.8, 0.42);
  foreDerrick.rotation.z = 0.78;

  const mainMast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.22, 12.6, 10)), mastTimberMat);
  mainMast.position.set(-13.6, 9.6, 0);
  mainMast.rotation.z = -0.05;
  mainMast.castShadow = true;
  const mainCrosstree = new THREE.Mesh(track(new THREE.BoxGeometry(0.2, 0.16, 2.2)), whiteDeck);
  mainCrosstree.position.set(-13.4, 12.6, 0);
  const mainDerrick = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.1, 6.8, 8)), mastTimberMat);
  mainDerrick.position.set(-11.0, 7.3, -0.35);
  mainDerrick.rotation.z = -0.76;
  shipGroup.add(foreMast, foreCrosstree, foreDerrick, mainMast, mainCrosstree, mainDerrick);

  // Crisp steel standing rigging & stays
  const riggingPts = [
    12.5, 16.4, 0, 23.0, 4.3, 0,
    12.4, 13.5, 0, 12.2, 3.6, 3.8,
    12.4, 13.5, 0, 12.2, 3.6, -3.8,
    12.5, 16.4, 0, 1.5, 7.9, 0,
    -13.3, 15.6, 0, 1.2, 7.9, 0,
    -13.4, 12.6, 0, -13.6, 3.6, 3.8,
    -13.4, 12.6, 0, -13.6, 3.6, -3.8,
    -13.3, 15.6, 0, -20.5, 4.2, 0,
    -3.0, 10.6, 0, -3.5, 5.8, 3.4,
    -3.0, 10.6, 0, -3.5, 5.8, -3.4,
  ];
  const riggingGeo = track(new THREE.BufferGeometry());
  riggingGeo.setAttribute('position', new THREE.Float32BufferAttribute(riggingPts, 3));
  const riggingMat = track(new THREE.LineBasicMaterial({ color: 0x26292d, transparent: true, opacity: 0.72 }));
  shipGroup.add(new THREE.LineSegments(riggingGeo, riggingMat));

  // Procedural soft-feathered coal smoke puff texture + wind-drifted billboard sprites
  const smokeCanvas = document.createElement('canvas');
  smokeCanvas.width = 256;
  smokeCanvas.height = 256;
  const smCtx = smokeCanvas.getContext('2d')!;
  const lobes: [number, number, number, number][] = [
    [128, 128, 114, 0.56],
    [104, 116, 76, 0.34],
    [152, 120, 74, 0.32],
    [124, 148, 78, 0.30],
    [128, 96, 68, 0.28],
  ];
  lobes.forEach(([cx, cy, r, a]) => {
    const g = smCtx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    g.addColorStop(0, `rgba(218, 222, 228, ${a})`);
    g.addColorStop(0.42, `rgba(176, 182, 190, ${a * 0.58})`);
    g.addColorStop(0.76, `rgba(132, 138, 146, ${a * 0.18})`);
    g.addColorStop(1, 'rgba(120, 126, 134, 0)');
    smCtx.fillStyle = g;
    smCtx.fillRect(0, 0, 256, 256);
  });
  const shipSmokeTex = track(new THREE.CanvasTexture(smokeCanvas));
  shipSmokeTex.colorSpace = THREE.SRGBColorSpace;
  const shipSmokePuffs: THREE.Sprite[] = [];
  for (let s = 0; s < 14; s++) {
    const puffMat = track(
      new THREE.SpriteMaterial({
        map: shipSmokeTex,
        color: s % 3 === 0 ? 0x5c6066 : 0x72777e,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      })
    );
    const puff = new THREE.Sprite(puffMat);
    shipGroup.add(puff);
    shipSmokePuffs.push(puff);
  }
  group.add(shipGroup);

  // Timber fenders on the wharf face, bollards on the deck edge, and the steamer's head, stern and spring lines.
  const fenderMat = track(new THREE.MeshStandardMaterial({ color: 0x3a2e22, roughness: 0.92 }));
  const fenderGeo = track(new THREE.BoxGeometry(0.22, 2.6, 0.22));
  for (let fx = 124; fx <= 172; fx += 4) {
    if (fx > WHARF_DECK_SPEC.xMax - 0.3) break;
    const fender = new THREE.Mesh(fenderGeo, fenderMat);
    fender.position.set(fx, WHARF_DECK_SPEC.topY - 1.25, WHARF_DECK_SPEC.zMin - 0.12);
    group.add(fender);
  }
  const wharfBollardGeo = track(new THREE.CylinderGeometry(0.17, 0.21, 0.5, 8));
  const wharfBollardCapGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 8));
  WHARF_MOORING_BOLLARDS.forEach(([bx, bz]) => {
    const bol = new THREE.Mesh(wharfBollardGeo, bollardMat);
    bol.position.set(bx, WHARF_DECK_SPEC.topY + 0.25, bz);
    bol.castShadow = true;
    const cap = new THREE.Mesh(wharfBollardCapGeo, bollardMat);
    cap.position.set(bx, WHARF_DECK_SPEC.topY + 0.52, bz);
    group.add(bol, cap);
  });
  // [ship-local fairlead (x, y, z), bollard index]: head line, forward spring, after spring, stern line.
  // 13 Dec playtest (Gilles, vs the HMS Philomel at Auckland photo, 1914): each rope must leave the ship through a
  // fairlead on the wharf-side edge (forecastle and poop ends, sheer amidships), outboard of every deckhouse, and
  // run down to a bollard at the wharf edge as a visible hemp rope, not a hairline from inside the saloon.
  const mooringLines: { local: THREE.Vector3; bollard: number }[] = [
    { local: new THREE.Vector3(18.6, 4.34, 2.78), bollard: 3 },
    { local: new THREE.Vector3(8.0, 3.52, 4.35), bollard: 1 },
    { local: new THREE.Vector3(-8.0, 3.52, 4.35), bollard: 2 },
    { local: new THREE.Vector3(-19.0, 4.16, 3.78), bollard: 0 },
  ];
  const fairleadMat = track(new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.55, metalness: 0.4 }));
  const fairleadBase = track(new THREE.BoxGeometry(0.62, 0.12, 0.34));
  const fairleadHorn = track(new THREE.BoxGeometry(0.12, 0.22, 0.3));
  const bittGeo = track(new THREE.CylinderGeometry(0.11, 0.12, 0.42, 8));
  mooringLines.forEach((ml) => {
    const chock = new THREE.Group();
    chock.position.set(ml.local.x, ml.local.y - 0.08, ml.local.z - 0.12);
    const base = new THREE.Mesh(fairleadBase, fairleadMat);
    const hornA = new THREE.Mesh(fairleadHorn, fairleadMat);
    hornA.position.set(-0.25, 0.15, 0);
    const hornB = new THREE.Mesh(fairleadHorn, fairleadMat);
    hornB.position.set(0.25, 0.15, 0);
    chock.add(base, hornA, hornB);
    // Twin bitts inboard of the fairlead, where the rope is made fast on deck.
    [-0.28, 0.28].forEach((bxo) => {
      const bitt = new THREE.Mesh(bittGeo, fairleadMat);
      bitt.position.set(bxo, 0.2, -0.75);
      chock.add(bitt);
    });
    shipGroup.add(chock);
  });
  const MOOR_SEGS = 12;
  const ROPE_R = 0.045;
  const ropeMat = track(new THREE.MeshStandardMaterial({ color: 0x8b7752, roughness: 0.95 }));
  const ropeSegGeo = track(new THREE.CylinderGeometry(ROPE_R, ROPE_R, 1, 6, 1, true));
  const ropeMesh = new THREE.InstancedMesh(ropeSegGeo, ropeMat, mooringLines.length * (MOOR_SEGS + 1));
  // The ropes move with the ship by a metre at most: one fixed sphere round all four.
  ropeMesh.boundingSphere = new THREE.Sphere(shipGroup.position.clone(), 40);
  ropeMesh.castShadow = true;
  group.add(ropeMesh);
  // The eye of each rope dropped over its bollard.
  const eyeGeo = track(new THREE.TorusGeometry(0.25, ROPE_R, 6, 14));
  mooringLines.forEach((ml) => {
    const [bx, bz] = WHARF_MOORING_BOLLARDS[ml.bollard];
    const eye = new THREE.Mesh(eyeGeo, ropeMat);
    eye.rotation.x = Math.PI / 2;
    eye.position.set(bx, WHARF_DECK_SPEC.topY + 0.4, bz);
    group.add(eye);
  });
  const moorTmp = new THREE.Vector3();
  const segA = new THREE.Vector3();
  const segB = new THREE.Vector3();
  const segDir = new THREE.Vector3();
  const segMid = new THREE.Vector3();
  const segQuat = new THREE.Quaternion();
  const segScale = new THREE.Vector3();
  const segMat = new THREE.Matrix4();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const updateMooringLines = () => {
    shipGroup.updateMatrixWorld(true);
    let idx = 0;
    const put = (a: THREE.Vector3, b: THREE.Vector3) => {
      segDir.subVectors(b, a);
      const len = segDir.length();
      segMid.addVectors(a, b).multiplyScalar(0.5);
      segQuat.setFromUnitVectors(yAxis, segDir.multiplyScalar(1 / Math.max(len, 1e-4)));
      segScale.set(1, len, 1);
      segMat.compose(segMid, segQuat, segScale);
      ropeMesh.setMatrixAt(idx++, segMat);
    };
    mooringLines.forEach((ml) => {
      moorTmp.copy(ml.local);
      shipGroup.localToWorld(moorTmp);
      const [bx, bz] = WHARF_MOORING_BOLLARDS[ml.bollard];
      const ex = bx;
      const ey = WHARF_DECK_SPEC.topY + 0.42;
      const ez = bz;
      const span = Math.hypot(ex - moorTmp.x, ez - moorTmp.z);
      const sag = Math.min(0.45, span * 0.02);
      for (let k = 0; k < MOOR_SEGS; k++) {
        const t0 = k / MOOR_SEGS;
        const t1 = (k + 1) / MOOR_SEGS;
        segA.set(
          moorTmp.x + (ex - moorTmp.x) * t0,
          moorTmp.y + (ey - moorTmp.y) * t0 - sag * 4 * t0 * (1 - t0),
          moorTmp.z + (ez - moorTmp.z) * t0
        );
        segB.set(
          moorTmp.x + (ex - moorTmp.x) * t1,
          moorTmp.y + (ey - moorTmp.y) * t1 - sag * 4 * t1 * (1 - t1),
          moorTmp.z + (ez - moorTmp.z) * t1
        );
        put(segA, segB);
      }
      // Short inboard lead from the fairlead to the bitts on deck.
      segA.copy(ml.local);
      segA.y += 0.1;
      shipGroup.localToWorld(segA);
      segB.set(ml.local.x, ml.local.y + 0.18, ml.local.z - 0.87);
      shipGroup.localToWorld(segB);
      put(segB, segA);
    });
    ropeMesh.count = idx;
    ropeMesh.instanceMatrix.needsUpdate = true;
  };
  updateMooringLines();

  const harbour: HarbourWater = createHarbourWater();
  group.add(harbour.mesh);

  tagKind(group, 'harbour');

  // ---------------------------------------------------------------------------
  // 4. Historical Whitestone Victorian Buildings (Extended Precinct + Thames & Severn)
  // ---------------------------------------------------------------------------
  const ironRoofMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.corrugatedIron,
      roughness: 0.68,
      metalness: 0.45,
    })
  );
  applySnowMixShader(ironRoofMat, 0.85, 0xe9eff5);
  const cNormalRedOxideRoof = new THREE.Color(0x7c3a2f);
  const redOxideRoofMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.corrugatedIron,
      color: cNormalRedOxideRoof.clone(),
      roughness: 0.68,
      metalness: 0.35,
    })
  );
  applySnowMixShader(redOxideRoofMat, 0.85, 0xe9eff5);
  const archedWinMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.archedWindow,
      roughness: 0.34,
      metalness: 0.22,
      emissive: new THREE.Color(0xffb454),
      emissiveIntensity: 0,
    })
  );
  const shopfrontWinMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.shopfrontWindow,
      roughness: 0.25,
      metalness: 0.16,
      emissive: new THREE.Color(0xffbe68),
      emissiveIntensity: 0,
    })
  );
  const timberDoorMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.timberDoors,
      color: 0x6b251f,
      roughness: 0.76,
    })
  );
  const timberDoorGreenMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.timberDoors,
      color: 0x223e2d,
      roughness: 0.76,
    })
  );
  const wroughtIronMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1d2022,
      roughness: 0.55,
      metalness: 0.7,
    })
  );
  const joineryDarkGreenMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x213c2b,
      roughness: 0.58,
      metalness: 0.28,
    })
  );
  const joineryDarkRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x62231d,
      roughness: 0.58,
      metalness: 0.28,
    })
  );
  const ironLaceGreenMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.castIronLace,
      color: 0x213c2b,
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.55,
      metalness: 0.45,
    })
  );
  const ironLaceRedMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.castIronLace,
      color: 0x62231d,
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.55,
      metalness: 0.45,
    })
  );
  const balustradeMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.balustradeStone,
      transparent: true,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.02,
    })
  );
  const awningMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.stripedAwning,
      side: THREE.DoubleSide,
      roughness: 0.88,
    })
  );
  const openWinMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.openSashWindow,
      roughness: 0.42,
      metalness: 0.1,
      emissive: new THREE.Color(0xffb85c),
      emissiveIntensity: 0.08,
    })
  );
  // C-064 / H-033: Oamaru Opera House (1907) had its own electric plant; all other buildings & lamps stay warm gas.
  const operaElectricEmissive = new THREE.Color(0xf4f8ff);
  const operaArchedWinMat = track(
    new THREE.MeshStandardMaterial({
      name: 'opera-electric-arched-window',
      map: textures.archedWindow,
      roughness: 0.3,
      metalness: 0.22,
      emissive: operaElectricEmissive,
      emissiveIntensity: 0,
    })
  );
  const operaShopfrontWinMat = track(
    new THREE.MeshStandardMaterial({
      name: 'opera-electric-shopfront-window',
      map: textures.shopfrontWindow,
      roughness: 0.22,
      metalness: 0.16,
      emissive: operaElectricEmissive,
      emissiveIntensity: 0,
    })
  );
  const operaOpenWinMat = track(
    new THREE.MeshStandardMaterial({
      name: 'opera-electric-open-window',
      map: textures.openSashWindow,
      roughness: 0.38,
      metalness: 0.1,
      emissive: operaElectricEmissive,
      emissiveIntensity: 0.06,
    })
  );
  const openDoorInteriorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x382819,
      roughness: 0.88,
      emissive: new THREE.Color(0xffa742),
      emissiveIntensity: 0.22,
    })
  );
  const windowRecessMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x16120e,
      roughness: 0.95,
    })
  );
  const sackBurlapMat = track(new THREE.MeshStandardMaterial({ color: 0x9b8662, roughness: 0.94 }));
  const planterLeafMat = track(new THREE.MeshStandardMaterial({ color: 0x3b5c34, roughness: 0.88 }));
  const flowerRedMat = track(new THREE.MeshStandardMaterial({ color: 0xb63f38, roughness: 0.8 }));
  const brassHardwareMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd4a64a, roughness: 0.28, metalness: 0.88 })
  );
  const posterBoardMat = track(
    new THREE.MeshStandardMaterial({ map: textures.posterCollage, roughness: 0.72 })
  );

  // Pre-cached 1914 Mural, Blade Trade Sign & Sidewalk A-Frame Materials
  const muralAdMats = (
    [
      ['PUBLIC AUCTION', 'Grain, Chaff & Implements · Saturday', '#1c2d38', '#f4ebd6', '#d8aa54'],
      ['TO LET', 'Stone Warehouse · Harbour St Apply Within', '#3c1b18', '#f5ede0', '#dfaf58'],
      ['Ford Model T', 'The Universal Car · £175 F.O.B.', '#1b2430', '#f4efe3', '#e0b75e'],
      ['Wool & Grain Sale', 'Public Auction Every Tuesday', '#261e17', '#f0e4ca', '#c9883a'],
      ['PUBLIC NOTICE', 'Borough By-Law · Keep To The Left', '#29261b', '#f6edd8', '#d8a84e'],
      ['Oamaru Mail', 'Evening Paper · 1d', '#dfd3b9', '#251e18', '#862b22'],
    ] as const
  ).map(([h, s, bg, fg, acc]) =>
    track(
      new THREE.MeshStandardMaterial({
        map: textures.createVintageAdTexture(h, s, bg, fg, acc, 'mural'),
        roughness: 0.82,
      })
    )
  );

  const bladeSignMats = (
    [
      ['Tea Rooms', 'Luncheon 6d', '#242f26', '#f4ead2', '#dfc074'],
      ['Chemist', 'Apothecary', '#1b2634', '#f2ece0', '#e0b765'],
      ['Bootmaker', 'Repairs Daily', '#35221a', '#f2e8d5', '#d9a44f'],
      ['Drapery', 'Silks & Hats', '#331d25', '#f6eee4', '#e3bc75'],
      ['Saddlery', 'Harness & Whip', '#2b2319', '#efe5cf', '#d59d4a'],
      ['Billiards', 'Club Saloon', '#1c2b23', '#f2e8d2', '#d7b05d'],
      ['Tobacconist', 'Finest Cigars', '#2f1e18', '#f4ead6', '#deab56'],
      ['Watchmaker', 'Optician', '#1e222a', '#f3ede0', '#dfc074'],
    ] as const
  ).map(([h, s, bg, fg, acc]) =>
    track(
      new THREE.MeshStandardMaterial({
        map: textures.createVintageAdTexture(h, s, bg, fg, acc, 'blade'),
        roughness: 0.62,
      })
    )
  );

  const aboardSignMats = (
    [
      ['Hot Pies & Tea', 'Served Fresh · 6d', '#231e19', '#f5ecda', '#d8a852'],
      ['Saturday Market', 'Otago Fruit & Eggs', '#1f2c22', '#f3ecda', '#d9b563'],
      ['Opera Tonight', '8 PM · Dress Circle 2/-', '#331b1f', '#f6efe2', '#e0b768'],
      ['Wool & Grain', 'Auction Tuesday 10 AM', '#26231c', '#f2e8d3', '#d5a44f'],
      ['Motor Trials', 'Harbour St Circuit 1914', '#1b2633', '#f4eee2', '#e2ba6a'],
      ['Best Flour', 'Stone-Ground Otago Wheat', '#2c2219', '#f4ebd8', '#d7a450'],
    ] as const
  ).map(([h, s, bg, fg, acc]) =>
    track(
      new THREE.MeshStandardMaterial({
        map: textures.createVintageAdTexture(h, s, bg, fg, acc, 'aboard'),
        roughness: 0.72,
      })
    )
  );

  // Dirty, torn & peeling 1914 pasted billboards / adverts for less prestigious working-district walls
  const peelingBillboardMats = (
    [
      ['PUBLIC AUCTION', 'HORSES · HARNESS · FARM DRAYS', '#cbb892', '#261b12', '#7e251e'],
      ['DUNLOP TYRES', 'FOR ROUGH OTAGO ROADS', '#c7bda6', '#1c242b', '#8c3b1b'],
      ['OAMARU WOOLLEN', 'PURE MERINO TWEEDS & RUGS', '#d0c2a4', '#221c15', '#2a4a3a'],
      ['BOVRIL BEEF', 'PREVENTS THAT SINKING FEELING', '#cbb78f', '#281812', '#82221b'],
      ['TO LET', 'CENTRAL STONE WAREHOUSE & STORE', '#c8bba0', '#1d1c16', '#3d4c2a'],
      ['OAMARU MAIL', 'LATEST SHIPPING & TRIAL NEWS', '#d4c8ae', '#1f1b18', '#5e2c22'],
      ['FORD MODEL T', 'SPARES · TYRES · MAGNETO COILS', '#c3bbb0', '#1a202c', '#7a4d1d'],
    ] as const
  ).map(([h, s, bg, fg, acc], idx) =>
    track(
      new THREE.MeshStandardMaterial({
        map: textures.createPeelingPosterTexture(h, s, bg, fg, acc, idx + 11),
        roughness: 0.92,
      })
    )
  );
  const peelingPosterGeo = track(new THREE.PlaneGeometry(3.4, 2.15));
  const peelingPosterSmallGeo = track(new THREE.PlaneGeometry(2.15, 1.38));

  // Shared Architectural Relief Geometries & Depth-Safe Offsets (>= FACADE_MIN_PROUD at 250 m)
  const WIN_RECESS_Z = 0.015; // Box depth 0.08 -> back at -0.025, front face at +0.055 (>= FACADE_MIN_PROUD)
  const WIN_GLASS_Z = 0.105; // +5.0 cm proud of recess front face (> DEPTH_STEP_250M) and +10.5 cm proud of wall
  const WIN_SILL_Z = 0.16;
  const WIN_JAMB_Z = 0.10;
  const WIN_LINTEL_Z = 0.12;
  const WIN_KEYSTONE_Z = 0.16;

  const winRecessGeo = track(new THREE.BoxGeometry(1.82, 2.6, 0.08));
  const winGeo = track(new THREE.PlaneGeometry(1.72, 2.52));
  const winSillGeo = track(new THREE.BoxGeometry(2.14, 0.16, 0.36));
  const winJambGeo = track(new THREE.BoxGeometry(0.18, 2.66, 0.24));
  const winLintelGeo = track(new THREE.BoxGeometry(2.12, 0.26, 0.28));
  const winKeystoneGeo = track(new THREE.BoxGeometry(0.32, 0.36, 0.34));
  const doorGeo = track(new THREE.BoxGeometry(2.55, 3.25, 0.2));
  const doorLeafGeo = track(new THREE.BoxGeometry(1.18, 3.18, 0.1));
  const doorInteriorGeo = track(new THREE.PlaneGeometry(2.48, 3.22));
  const windowPlanterGeo = track(new THREE.BoxGeometry(1.72, 0.24, 0.32));
  const crateSmallGeo = track(new THREE.BoxGeometry(0.68, 0.56, 0.54));
  const sackGeo = track(new THREE.CylinderGeometry(0.24, 0.27, 0.72, 8));
  const bladePanelGeo = track(new THREE.BoxGeometry(0.08, 0.58, 1.08));
  const bladeArmGeo = track(new THREE.BoxGeometry(0.06, 0.06, 1.25));
  const aboardFaceGeo = track(new THREE.BoxGeometry(0.76, 1.06, 0.05));
  const muralGeo = track(new THREE.PlaneGeometry(6.8, 4.1));
  const quoinGeo = track(new THREE.BoxGeometry(0.68, 0.56, 0.32));
  const dentilGeo = track(new THREE.BoxGeometry(0.28, 0.26, 0.28));
  const drainPipeGeo = track(new THREE.CylinderGeometry(0.065, 0.065, 1, 7));
  const chimneyPotGeo = track(new THREE.CylinderGeometry(0.18, 0.22, 0.58, 8));
  const capitalBellGeo = track(new THREE.CylinderGeometry(0.38, 0.23, 0.44, 12));
  const capitalAbacusGeo = track(new THREE.BoxGeometry(0.76, 0.14, 0.76));
  const colBaseGeo = track(new THREE.BoxGeometry(0.7, 0.36, 0.7));
  const spandrelGeo = track(new THREE.BoxGeometry(0.08, 0.54, 0.54));
  const triWinPedGeo = track(new THREE.ConeGeometry(1.12, 0.56, 3));
  triWinPedGeo.rotateY(Math.PI / 2);
  triWinPedGeo.scale(0.18, 1, 1);

  const cornerLanternGlowMats: THREE.MeshStandardMaterial[] = [];
  const clockHands: { hour: THREE.Group; minute: THREE.Group; faceMat: THREE.MeshStandardMaterial }[] = [];
  let buildingSeedIdx = 0;
  const chimneys: Chimney[] = [];

  const buildings: BuildingSpec[] = [
    // Harbour St North Arcade
    {
      x: -2,
      z: -24,
      w: 20,
      d: 24,
      floors: 2,
      facing: 'south',
      variant: 'corinthian-temple',
      title: 'Loan & Mercantile',
      subtitle: 'N.Z. Wool & Grain Agency · Est. 1882',
      signStyle: 'ghost',
    },
    {
      x: 22,
      z: -24,
      w: 24,
      d: 24,
      floors: 3,
      facing: 'south',
      variant: 'grain-hoist',
      title: 'Connell & Clowes',
      subtitle: 'Harbour Street',
      signBg: '#2b241d',
      signStyle: 'ghost',
    },
    {
      x: 48,
      z: -24,
      w: 22,
      d: 24,
      floors: 2,
      facing: 'south',
      variant: 'greek-revival',
      title: 'A. H. Maude',
      subtitle: 'Harbour Street',
    },
    {
      x: 72,
      z: -24,
      w: 22,
      d: 24,
      floors: 2,
      facing: 'south',
      variant: 'venetian-gothic',
      title: 'Oamaru Harbour Board',
      subtitle: 'Port Authority · Est. 1876',
      signBg: '#1c2b33',
    },
    // Harbour St South Arcade
    {
      x: 0,
      z: 25,
      w: 22,
      d: 26,
      floors: 2,
      facing: 'north',
      variant: 'greek-revival',
      title: 'Dalgety, Rattray & Co.',
      subtitle: 'Harbour Street',
    },
    {
      x: 24,
      z: 25,
      w: 22,
      d: 26,
      floors: 2,
      facing: 'north',
      variant: 'carriage-arch',
      title: 'TIMBER & IRONMONGERY',
      subtitle: 'Builders & Hardware',
      signBg: '#2e221b',
    },
    {
      x: 49,
      z: 25,
      w: 24,
      d: 26,
      floors: 3,
      facing: 'north',
      variant: 'grain-hoist',
      title: 'SEED & PRODUCE STORE',
      subtitle: 'Chaff & Grain',
    },
    {
      x: 73,
      z: 25,
      w: 20,
      d: 26,
      floors: 2,
      facing: 'north',
      variant: 'italianate-verandah',
      title: 'PRIVATE HOTEL',
      subtitle: 'Board & Lodging',
      signBg: '#321c1d',
    },
    // Criterion Hotel & Union Bank
    {
      x: -48,
      z: 23,
      w: 23,
      d: 22,
      floors: 3,
      facing: 'north',
      variant: 'italianate-verandah',
      title: 'Criterion Hotel',
      subtitle: 'Temperance Hotel · Est. 1877',
      signBg: '#232d26',
    },
    {
      x: -76,
      z: 24,
      w: 28,
      d: 24,
      floors: 2,
      facing: 'north',
      variant: 'carriage-arch',
      title: 'LIVERY & BAIT STABLES',
      subtitle: 'Carriages & Horses',
    },
    {
      x: -49,
      z: -24,
      w: 24,
      d: 24,
      floors: 2,
      facing: 'south',
      variant: 'greek-revival',
      title: 'Union Bank of Australia',
      subtitle: 'Harbour & Tyne',
      signBg: '#1c242b',
    },
    // Bank of New South Wales on Thames & Itchen
    {
      x: -82,
      z: -48,
      w: 20,
      d: 22,
      floors: 2,
      facing: 'west',
      variant: 'portico-palazzo',
      title: 'Bank of New South Wales',
      subtitle: 'Thames St Portico · Est. 1883',
      signBg: '#1f232c',
    },
    // Extended Thames–Severn Civic Block
    {
      x: -126,
      z: -20,
      w: 20,
      d: 22,
      floors: 2,
      facing: 'east',
      variant: 'clocktower-civic',
      title: 'Chief Post Office',
      subtitle: 'Oamaru Postal & Telegraph · 1884',
      signBg: '#2b201b',
    },
    {
      x: -126,
      z: 18,
      w: 22,
      d: 24,
      floors: 3,
      facing: 'east',
      variant: 'corinthian-temple',
      title: 'Oamaru Town Hall & Opera House',
      subtitle: 'Thames Street · 1907',
      signBg: '#331d21',
    },
    {
      x: -128,
      z: 52,
      w: 20,
      d: 24,
      floors: 2,
      facing: 'west',
      variant: 'portico-palazzo',
      title: 'Oamaru Courthouse',
      subtitle: 'Severn Street · 1882–83',
      signBg: '#1f2429',
    },
    {
      x: -128,
      z: 84,
      w: 20,
      d: 24,
      floors: 2,
      facing: 'west',
      variant: 'greek-revival',
      title: 'Oamaru Athenaeum',
      subtitle: 'Mechanics Institute & Library',
    },
    // Southern Wansbeck / Wanbrow Terrace Buildings
    {
      x: 47,
      z: 92,
      w: 22,
      d: 20,
      floors: 2,
      facing: 'south',
      variant: 'italianate-verandah',
      title: 'COASTAL RESIDENCE',
      subtitle: 'South Terrace',
      signBg: '#212b26',
    },
    {
      x: -54,
      z: 92,
      w: 22,
      d: 20,
      floors: 2,
      facing: 'south',
      variant: 'greek-revival',
      title: 'WOOL & SKIN STORE',
      subtitle: 'South Terrace',
    },
    // Denser Precinct Block Infills (North-West, Harbour North, South-West, South Quay, Civic)
    {
      x: -76,
      z: -24,
      w: 24,
      d: 22,
      floors: 2,
      facing: 'south',
      variant: 'italianate-verandah',
      title: 'FELLMONGERY & WOOL',
      subtitle: 'Wool Store',
      signBg: '#27241e',
    },
    {
      x: -52,
      z: -48,
      w: 24,
      d: 20,
      floors: 2,
      facing: 'north',
      variant: 'greek-revival',
      title: 'Bank of New Zealand',
      subtitle: 'Itchen Street · Bank from 1895',
    },
    {
      x: -2,
      z: -47,
      w: 20,
      d: 20,
      floors: 2,
      facing: 'north',
      variant: 'carriage-arch',
      title: 'IRON FOUNDRY & FORGE',
      subtitle: 'Agricultural Repairs',
      signBg: '#2e241d',
    },
    {
      x: -82,
      z: 55,
      w: 24,
      d: 20,
      floors: 2,
      facing: 'west',
      variant: 'venetian-gothic',
      title: 'National Bank',
      subtitle: 'Thames Street',
      signBg: '#1e272e',
    },
    {
      x: -82,
      z: 87,
      w: 22,
      d: 20,
      floors: 2,
      facing: 'west',
      variant: 'italianate-verandah',
      title: 'Queen’s Hotel',
      subtitle: 'Private Hotel',
      signBg: '#2f1f21',
    },
    {
      x: -47,
      z: 56,
      w: 24,
      d: 20,
      floors: 2,
      facing: 'east',
      variant: 'grain-hoist',
      title: 'Oamaru Mail',
      subtitle: 'Harbour & Tyne',
    },
    {
      x: 0,
      z: 56,
      w: 24,
      d: 20,
      floors: 2,
      facing: 'west',
      variant: 'corinthian-temple',
      title: 'Neill Brothers',
      subtitle: 'Tyne Street',
      signBg: '#232c24',
    },
    {
      x: 73,
      z: 56,
      w: 22,
      d: 20,
      floors: 2,
      facing: 'east',
      variant: 'grain-hoist',
      title: 'CUSTOMS BOND STORE',
      subtitle: 'Wharfage & Cargo',
      signBg: '#26231d',
    },
    {
      x: 73,
      z: 84,
      w: 20,
      d: 20,
      floors: 2,
      facing: 'east',
      variant: 'greek-revival',
      title: "SAILORS' READING ROOM",
      subtitle: 'Quay Side',
    },
    {
      x: -127,
      z: -48,
      w: 20,
      d: 20,
      floors: 2,
      facing: 'north',
      variant: 'greek-revival',
      title: 'Star & Garter',
      subtitle: 'Itchen Street',
      signBg: '#31201d',
    },
    // Outer Itchen St North Terrace (z = -89, facing south)
    {
      x: -78,
      z: -89,
      w: 24,
      d: 20,
      floors: 2,
      facing: 'south',
      variant: 'greek-revival',
      title: 'J. G. Flett',
      subtitle: 'Bookseller',
    },
    {
      x: -50,
      z: -89,
      w: 24,
      d: 20,
      floors: 2,
      facing: 'south',
      variant: 'venetian-gothic',
      title: 'FLOUR & GRAIN DEPOT',
      subtitle: 'Milling & Cartage',
      signBg: '#252a30',
    },
    {
      x: 14,
      z: -89,
      w: 24,
      d: 20,
      floors: 2,
      facing: 'south',
      variant: 'portico-palazzo',
      title: 'CHAMBERS & OFFICES',
      subtitle: 'Itchen Street',
      signBg: '#22262c',
    },
    {
      x: 44,
      z: -89,
      w: 24,
      d: 20,
      floors: 3,
      facing: 'south',
      variant: 'grain-hoist',
      title: 'N.Z. Elevator Company',
      subtitle: 'Grain Store',
    },
    // Outer Severn St Western Terrace (x = -173, facing east)
    {
      x: -173,
      z: -30,
      w: 22,
      d: 20,
      floors: 2,
      facing: 'east',
      variant: 'italianate-verandah',
      title: 'STONE RESIDENCE',
      subtitle: 'Severn Terrace',
      signBg: '#232b24',
    },
    {
      x: -173,
      z: 18,
      w: 24,
      d: 20,
      floors: 2,
      facing: 'east',
      variant: 'corinthian-temple',
      title: 'STONE HALL',
      subtitle: 'Severn Street',
      signBg: '#2a2220',
    },
    {
      x: -173,
      z: 64,
      w: 24,
      d: 20,
      floors: 2,
      facing: 'east',
      variant: 'greek-revival',
      title: 'SPORTS PAVILION',
      subtitle: 'Severn Street',
    },
    {
      x: FLOUR_MILL.x,
      z: FLOUR_MILL.z,
      w: FLOUR_MILL.width,
      d: FLOUR_MILL.depth,
      floors: 3,
      facing: 'west',
      variant: 'grain-hoist',
      title: 'STEAM FLOUR MILL',
      subtitle: 'North Road',
      signBg: '#27231e',
      signStyle: 'ghost',
    },
  ];

  const buildHistoricalFacade = (spec: BuildingSpec) => {
    const bGroup = new THREE.Group();
    const bYaw =
      spec.facing === 'north'
        ? Math.PI
        : spec.facing === 'west'
          ? -Math.PI / 2
          : spec.facing === 'east'
            ? Math.PI / 2
            : 0;
    const placement = sampleFootprintGround(spec.x, spec.z, spec.w + 0.14, spec.d + 0.14, bYaw, 0.55);
    const baseH = placement.floorY;
    bGroup.position.set(spec.x, baseH, spec.z);
    bGroup.rotation.y = bYaw;

    const floorH = 4.15;
    const totalH = spec.floors * floorH;
    // Reserved entablature frieze band above column/pilaster capitals so fascia/ghost signs never intersect columns or canopies.
    const friezeH = 1.76;
    const facadeTopY = totalH + friezeH;
    const frontZ = spec.d * 0.5;

    const titleUpper = spec.title.toUpperCase();
    const isCriterion = spec.title.includes('Criterion');
    const isOperaHouse = spec.title.includes('Opera House');
    const isBankNSW =
      spec.title.includes('Bank of New South Wales') ||
      spec.title.includes('Courthouse') ||
      spec.title.includes('National Bank');
    const isLoanMercantile = spec.title.includes('Loan & Mercantile');
    const isQueens =
      spec.title.includes('Queen’s') ||
      titleUpper.includes('PRIVATE HOTEL');
    const isUnion =
      spec.title.includes('Union Bank') ||
      spec.title.includes('Post Office') ||
      spec.title.includes('Harbour Board');
    const hasCornerReturn =
      isCriterion ||
      isOperaHouse ||
      isBankNSW ||
      isLoanMercantile ||
      isQueens ||
      isUnion ||
      titleUpper.includes('FELLMONGERY');
    const hasBalustrade =
      isCriterion ||
      isBankNSW ||
      isOperaHouse ||
      isLoanMercantile ||
      spec.title.includes('Union Bank') ||
      spec.title.includes('Queen’s') ||
      titleUpper.includes('CHAMBERS');
    const isIndustrial = spec.variant === 'grain-hoist' || spec.variant === 'carriage-arch' || isLoanMercantile;
    const isCommercialGround =
      spec.variant === 'italianate-verandah' ||
      isCriterion ||
      isOperaHouse ||
      spec.title.includes('Dalgety') ||
      spec.title.includes('Oamaru Mail') ||
      titleUpper.includes('CHAMBERS') ||
      spec.title.includes('Neill Brothers') ||
      spec.title.includes('J. G. Flett');

    const localGroundY = (lx: number, lz: number): number => {
      const cosR = Math.cos(bYaw);
      const sinR = Math.sin(bYaw);
      const wx = spec.x + lx * cosR + lz * sinR;
      const wz = spec.z - lx * sinR + lz * cosR;
      return getRenderedGroundHeight(wx, wz) - baseH;
    };

    const isPrestigeCivic =
      isCriterion ||
      isOperaHouse ||
      isBankNSW ||
      isUnion ||
      spec.variant === 'clocktower-civic' ||
      spec.variant === 'corinthian-temple';
    const isWorkingGrade =
      isIndustrial ||
      titleUpper.includes('STABLES') ||
      titleUpper.includes('TIMBER') ||
      titleUpper.includes('WOOL') ||
      titleUpper.includes('GRAIN') ||
      titleUpper.includes('PRODUCE') ||
      titleUpper.includes('BOND') ||
      titleUpper.includes('MILL') ||
      titleUpper.includes('STORE') ||
      titleUpper.includes('FOUNDRY') ||
      titleUpper.includes('DEPOT') ||
      titleUpper.includes('ELEVATOR') ||
      spec.title.includes('Connell') ||
      (!isPrestigeCivic && buildingSeedIdx % 2 === 1);

    const renderScheme =
      !isPrestigeCivic && spec.variant !== 'venetian-gothic'
        ? spec.title.includes('PRIVATE HOTEL') ||
          spec.title.includes('COASTAL RESIDENCE') ||
          spec.title.includes('A. H. Maude') ||
          spec.title.includes('Oamaru Mail') ||
          spec.title.includes('J. G. Flett')
          ? 'cream'
          : spec.title.includes('Queen’s Hotel') ||
              spec.title.includes('Dalgety') ||
              spec.title.includes('Star & Garter')
            ? 'darkCream'
            : titleUpper.includes('STABLES') ||
                titleUpper.includes('FELLMONGERY') ||
                titleUpper.includes('SAILORS') ||
                titleUpper.includes('SPORTS PAVILION') ||
                titleUpper.includes('WOOL & SKIN')
              ? 'fawn'
              : null
        : null;

    const upperMat =
      spec.variant === 'venetian-gothic'
        ? polychromeMat
        : renderScheme === 'cream'
          ? creamRenderMat
          : renderScheme === 'darkCream'
            ? darkCreamRenderMat
            : renderScheme === 'fawn'
              ? fawnRenderMat
              : isWorkingGrade
                ? weatheredLimestoneMat
                : limestoneMat;
    const groundWallMat =
      renderScheme === 'fawn' || renderScheme === 'darkCream'
        ? upperMat
        : isWorkingGrade
          ? weatheredLimestoneMat
          : rusticatedMat;

    // Edwardian 3-colour schemes (H-031): alternating dark green / dark red joinery & bare / red-oxide roofs
    const useRedVerandah =
      titleUpper.includes('PRIVATE HOTEL') ||
      spec.title.includes('Queen’s') ||
      titleUpper.includes('FELLMONGERY') ||
      spec.title.includes('Dalgety') ||
      spec.title.includes('Oamaru Mail') ||
      (!isCriterion && !isOperaHouse && buildingSeedIdx % 2 === 1);
    const verandahJoineryMat = useRedVerandah ? joineryDarkRedMat : joineryDarkGreenMat;
    const verandahLaceMat = useRedVerandah ? ironLaceRedMat : ironLaceGreenMat;
    const doorMat =
      isCriterion || (buildingSeedIdx + (useRedVerandah ? 1 : 0)) % 2 === 0
        ? timberDoorMat
        : timberDoorGreenMat;
    const useRedOxideRoof =
      isCriterion ||
      titleUpper.includes('PRIVATE HOTEL') ||
      spec.title.includes('COASTAL RESIDENCE') ||
      spec.title.includes('Queen’s') ||
      titleUpper.includes('SAILORS') ||
      (!isOperaHouse && buildingSeedIdx % 2 === 1);
    const roofMat = useRedOxideRoof ? redOxideRoofMat : ironRoofMat;

    // Ground & Upper Stone Massing (plinth reaches cleanly below the lowest sampled corner)
    const foundationTopLocal = 0.16;
    const foundationBotLocal = placement.minGroundY - placement.margin - baseH;
    const foundationHeight = Math.max(0.65, foundationTopLocal - foundationBotLocal);
    const foundationMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(spec.w + 0.14, foundationHeight, spec.d + 0.14)),
      trimStoneMat
    );
    foundationMesh.position.y = foundationBotLocal + foundationHeight * 0.5;
    foundationMesh.receiveShadow = true;
    bGroup.add(foundationMesh);

    const doorFrontGroundY = Math.min(
      localGroundY(-1.2, frontZ + 0.35),
      localGroundY(1.2, frontZ + 0.35),
      localGroundY(0, frontZ + 0.65)
    );
    if (doorFrontGroundY < -0.06 && spec.variant !== 'portico-palazzo') {
      const stoopTop = 0.04;
      const stoopBot = doorFrontGroundY - 0.32;
      const stoopH = stoopTop - stoopBot;
      const stoopMesh = new THREE.Mesh(
        track(new THREE.BoxGeometry(3.4, stoopH, 0.95)),
        trimStoneMat
      );
      stoopMesh.position.set(0, stoopBot + stoopH * 0.5, frontZ + 0.42);
      stoopMesh.receiveShadow = true;
      bGroup.add(stoopMesh);
    }

    const groundMesh = new THREE.Mesh(track(new THREE.BoxGeometry(spec.w, floorH, spec.d)), groundWallMat);
    groundMesh.position.y = floorH * 0.5;
    groundMesh.castShadow = true;
    groundMesh.receiveShadow = true;
    bGroup.add(groundMesh);

    const upperH = Math.max(0, spec.floors - 1) * floorH + friezeH;
    const upperMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(spec.w, upperH, spec.d)),
      upperMat
    );
    upperMesh.position.y = floorH + upperH * 0.5;
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = true;
    bGroup.add(upperMesh);

    // Stringcourse Moulding Bands between stories
    for (let f = 1; f < spec.floors; f++) {
      const beltCourse = new THREE.Mesh(
        track(new THREE.BoxGeometry(spec.w + 0.42, 0.28, spec.d + 0.36)),
        trimStoneMat
      );
      beltCourse.position.y = f * floorH;
      bGroup.add(beltCourse);
    }

    // Layered Overhanging Cornice + Dentil Course + Balustraded/Panelled Parapet
    const lowerCornice = new THREE.Mesh(
      track(new THREE.BoxGeometry(spec.w + 0.52, 0.28, spec.d + 0.52)),
      trimStoneMat
    );
    lowerCornice.position.y = facadeTopY + 0.14;
    const upperCornice = new THREE.Mesh(
      track(new THREE.BoxGeometry(spec.w + 0.88, 0.36, spec.d + 0.88)),
      trimStoneMat
    );
    upperCornice.position.y = facadeTopY + 0.44;
    upperCornice.castShadow = true;
    bGroup.add(lowerCornice, upperCornice);

    // Dentil blocks tucked beneath front cornice overhang
    const dentilCount = Math.max(6, Math.floor(spec.w / 1.15));
    for (let d = 0; d < dentilCount; d++) {
      const dx = -spec.w * 0.47 + (d / Math.max(1, dentilCount - 1)) * (spec.w * 0.94);
      const dentil = new THREE.Mesh(dentilGeo, trimStoneMat);
      dentil.position.set(dx, facadeTopY + 0.18, frontZ + 0.18);
      bGroup.add(dentil);
    }

    // Parapet (Pierced Balustrade segmented strictly between Solid Stone Piers so no Z-fighting occurs; proud >= 0.07 m)
    const parapetH = isCriterion || isOperaHouse ? 1.24 : 1.02;
    if (hasBalustrade) {
      const pierXs = [-spec.w * 0.48, -spec.w * 0.24, 0, spec.w * 0.24, spec.w * 0.48];
      const pierW = 0.68;
      const pierY = facadeTopY + 0.62 + parapetH * 0.5;
      const balProudZ = frontZ + 0.07; // +0.07 m proud of wall (> 2 * DEPTH_STEP_250M)
      const pierGeo = track(new THREE.BoxGeometry(pierW, parapetH + 0.16, 0.56));
      const urnGeo = track(new THREE.CylinderGeometry(0.22, 0.13, 0.68, 10));

      for (let b = 0; b < pierXs.length - 1; b++) {
        const bayX0 = pierXs[b] + pierW * 0.5 + 0.01;
        const bayX1 = pierXs[b + 1] - pierW * 0.5 - 0.01;
        const bayW = Math.max(0.4, bayX1 - bayX0);
        const bayCX = (bayX0 + bayX1) * 0.5;
        const bayGeo = track(new THREE.PlaneGeometry(bayW, parapetH));

        const balFront = new THREE.Mesh(bayGeo, balustradeMat);
        balFront.position.set(bayCX, pierY, balProudZ);
        const balBack = new THREE.Mesh(bayGeo, balustradeMat);
        balBack.position.set(bayCX, pierY, -balProudZ);
        bGroup.add(balFront, balBack);
      }

      pierXs.forEach((px, pIdx) => {
        const pier = new THREE.Mesh(pierGeo, trimStoneMat);
        pier.position.set(px, pierY, frontZ - 0.06);
        const pierBack = new THREE.Mesh(pierGeo, trimStoneMat);
        pierBack.position.set(px, pierY, -frontZ + 0.06);
        bGroup.add(pier, pierBack);
        if (pIdx !== 2) {
          const urn = new THREE.Mesh(urnGeo, trimStoneMat);
          urn.position.set(px, facadeTopY + 0.62 + parapetH + 0.42, frontZ - 0.06);
          bGroup.add(urn);
        }
      });
    } else {
      const parapet = new THREE.Mesh(
        track(new THREE.BoxGeometry(spec.w + 0.14, parapetH, spec.d + 0.14)),
        upperMat === polychromeMat ? limestoneMat : upperMat
      );
      parapet.position.y = facadeTopY + 0.62 + parapetH * 0.5;
      bGroup.add(parapet);

      const parapetCap = new THREE.Mesh(
        track(new THREE.BoxGeometry(spec.w + 0.34, 0.2, spec.d + 0.34)),
        trimStoneMat
      );
      parapetCap.position.y = facadeTopY + 0.62 + parapetH + 0.08;
      bGroup.add(parapetCap);
    }

    // Corner Rusticated Quoins + Cast-Iron Gutter Downpipes
    [-spec.w * 0.495, spec.w * 0.495].forEach((qx) => {
      for (let qy = 0.35; qy < totalH - 0.3; qy += 1.05) {
        const quoin = new THREE.Mesh(quoinGeo, trimStoneMat);
        quoin.position.set(qx, qy, frontZ - 0.02);
        bGroup.add(quoin);
      }
      const pipe = new THREE.Mesh(drainPipeGeo, wroughtIronMat);
      pipe.scale.set(1, facadeTopY + 0.15, 1);
      pipe.position.set(qx * 0.96, (facadeTopY + 0.15) * 0.5, frontZ + 0.14);
      bGroup.add(pipe);
    });

    const winArchedMat = isOperaHouse ? operaArchedWinMat : archedWinMat;
    const winShopMat = isOperaHouse ? operaShopfrontWinMat : shopfrontWinMat;
    const winOpenMat = isOperaHouse ? operaOpenWinMat : openWinMat;

    // Wrap-around Corner Side Windows + Painted 1914 Gable Wall Advertising Murals
    if (hasCornerReturn) {
      const sideCols = Math.max(2, Math.floor(spec.d / 5.2));
      [-1, 1].forEach((sideSign) => {
        const sideX = sideSign * (spec.w * 0.5);
        const sideRotY = sideSign * (Math.PI / 2);
        for (let f = 0; f < spec.floors; f++) {
          const fy = f * floorH + 2.08;
          for (let sc = 0; sc < sideCols; sc++) {
            const sz = spec.d * 0.32 - (sc / Math.max(1, sideCols - 1)) * (spec.d * 0.64);
            const sGroup = new THREE.Group();
            sGroup.position.set(sideX, fy, sz);
            sGroup.rotation.y = sideRotY;
            const recess = new THREE.Mesh(winRecessGeo, windowRecessMat);
            recess.position.z = WIN_RECESS_Z;
            const isSideOpen = (buildingSeedIdx + f + sc) % 3 === 0;
            const sWin = new THREE.Mesh(winGeo, isSideOpen ? winOpenMat : winArchedMat);
            sWin.position.z = WIN_GLASS_Z;
            const sill = new THREE.Mesh(winSillGeo, trimStoneMat);
            sill.position.set(0, -1.32, WIN_SILL_Z);
            const jambL = new THREE.Mesh(winJambGeo, trimStoneMat);
            jambL.position.set(-0.94, 0, WIN_JAMB_Z);
            const jambR = new THREE.Mesh(winJambGeo, trimStoneMat);
            jambR.position.set(0.94, 0, WIN_JAMB_Z);
            const lintel = new THREE.Mesh(winLintelGeo, trimStoneMat);
            lintel.position.set(0, 1.36, WIN_LINTEL_Z);
            const keystone = new THREE.Mesh(winKeystoneGeo, trimStoneMat);
            keystone.position.set(0, 1.44, WIN_KEYSTONE_Z);
            sGroup.add(recess, sWin, sill, jambL, jambR, lintel, keystone);
            bGroup.add(sGroup);
          }
        }
      });
    } else if (spec.floors >= 2) {
      // Exposed stone gable side-wall vintage painted murals + peeling 1914 pasted billboards on working-grade blocks
      const muralSide = buildingSeedIdx % 2 === 0 ? 1 : -1;
      const mural = new THREE.Mesh(muralGeo, muralAdMats[buildingSeedIdx % muralAdMats.length]);
      mural.position.set(muralSide * (spec.w * 0.5 + 0.06), floorH + 1.85, 0);
      mural.rotation.y = muralSide * (Math.PI / 2);
      bGroup.add(mural);
    }

    // Add dirty, torn & peeling 1914 billboards and pasted posters strictly on blank working-district side walls
    if (isWorkingGrade && !hasCornerReturn) {
      [-1, 1].forEach((sideSign, sIdx) => {
        const posterMat = peelingBillboardMats[(buildingSeedIdx * 2 + sIdx) % peelingBillboardMats.length];
        const poster = new THREE.Mesh(peelingPosterGeo, posterMat);
        poster.position.set(
          sideSign * (spec.w * 0.5 + 0.08),
          2.05 + ((buildingSeedIdx + sIdx) % 2) * 0.35,
          (sIdx === 0 ? 1 : -1) * Math.min(spec.d * 0.24, 3.2)
        );
        poster.rotation.y = sideSign * (Math.PI / 2);
        poster.rotation.z = (sIdx === 0 ? 1 : -1) * 0.018;
        bGroup.add(poster);
      });
    }

    // Hipped Corrugated Iron Roof (bare zinc or red-oxide painted iron, H-031) + Twin Chimneys
    const roofMesh = new THREE.Mesh(
      track(new THREE.ConeGeometry(Math.max(spec.w, spec.d) * 0.61, 2.75, 4)),
      roofMat
    );
    roofMesh.rotation.y = Math.PI / 4;
    roofMesh.position.y = facadeTopY + 1.88;
    bGroup.add(roofMesh);

    if (spec.variant !== 'clocktower-civic') {
      [-spec.w * 0.28, spec.w * 0.28].forEach((cx, flue) => {
        const chimney = new THREE.Mesh(track(new THREE.BoxGeometry(1.12, 2.35, 1.12)), rusticatedMat);
        chimney.position.set(cx, facadeTopY + 1.95, -spec.d * 0.22);
        chimney.castShadow = true;
        const capRing = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 0.2, 1.3)), trimStoneMat);
        capRing.position.set(cx, facadeTopY + 3.12, -spec.d * 0.22);
        const pot = new THREE.Mesh(chimneyPotGeo, limestoneMat);
        pot.position.set(cx, facadeTopY + 3.45, -spec.d * 0.22);
        bGroup.add(chimney, capRing, pot);
        const top = new THREE.Vector3(cx, facadeTopY + 3.74, -spec.d * 0.22).applyEuler(bGroup.rotation).add(bGroup.position);
        chimneys.push({ building: spec.title, flue, x: top.x, y: top.y, z: top.z });
      });
    }

    // Pilasters / Fluted Corinthian Columns (11-bay cadence for Criterion, classical bays elsewhere)
    const cols = isCriterion ? 6 : Math.max(3, Math.floor(spec.w / 4.0));
    const isRoundCol =
      spec.variant === 'corinthian-temple' || spec.variant === 'portico-palazzo' || isOperaHouse;
    const pilasterGeo = isRoundCol
      ? track(new THREE.CylinderGeometry(0.22, 0.26, totalH - 0.4, 12))
      : track(new THREE.BoxGeometry(0.46, totalH, 0.28));

    for (let c = 0; c <= cols; c++) {
      const px = -spec.w * 0.44 + (c / cols) * (spec.w * 0.88);
      const pz = frontZ + (isRoundCol ? 0.28 : 0.08);
      const pilaster = new THREE.Mesh(
        pilasterGeo,
        isRoundCol || renderScheme !== null ? trimStoneMat : limestoneMat
      );
      pilaster.position.set(px, totalH * 0.5, pz);
      pilaster.castShadow = true;
      bGroup.add(pilaster);

      // Carved Corinthian / Classical Capital & Molded Base
      const capAbacus = new THREE.Mesh(capitalAbacusGeo, trimStoneMat);
      capAbacus.position.set(px, totalH - 0.05, pz);
      bGroup.add(capAbacus);
      if (isRoundCol) {
        const bell = new THREE.Mesh(capitalBellGeo, trimStoneMat);
        bell.position.set(px, totalH - 0.3, pz);
        const colBase = new THREE.Mesh(colBaseGeo, trimStoneMat);
        colBase.position.set(px, 0.18, pz);
        bGroup.add(bell, colBase);
      } else {
        // Panelled Victorian drop ornament on Criterion & Italianate pilasters
        const dropOrn = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.44, 0.36)), trimStoneMat);
        dropOrn.position.set(px, totalH - 0.38, pz + 0.02);
        bGroup.add(dropOrn);
      }
    }

    // Recessed 3D Window Bays (Mix of Open Raised-Sash Windows, Planter Boxes, & Open Double Shop Doors!)
    for (let f = 0; f < spec.floors; f++) {
      const fy = f * floorH + 2.08;
      for (let c = 0; c < cols; c++) {
        const wx = -spec.w * 0.44 + ((c + 0.5) / cols) * (spec.w * 0.88);
        const isCenterBay = c === Math.floor(cols / 2);

        if (f === 0 && isCenterBay) {
          // Recessed double timber entrance with warm interior backing; commercial doors stand hospitably ajar!
          const jambL = new THREE.Mesh(winJambGeo, trimStoneMat);
          jambL.position.set(wx - 1.38, 1.72, frontZ + WIN_JAMB_Z);
          const jambR = new THREE.Mesh(winJambGeo, trimStoneMat);
          jambR.position.set(wx + 1.38, 1.72, frontZ + WIN_JAMB_Z);
          const lintel = new THREE.Mesh(
            track(new THREE.BoxGeometry(3.05, 0.32, 0.36)),
            trimStoneMat
          );
          lintel.position.set(wx, 3.45, frontZ + WIN_LINTEL_Z);
          bGroup.add(jambL, jambR, lintel);

          const isDoorOpen =
            isCommercialGround ||
            isQueens ||
            isIndustrial ||
            spec.title.includes('Star & Garter') ||
            buildingSeedIdx % 2 === 0;
          if (isDoorOpen) {
            const interiorBox = new THREE.Mesh(doorInteriorGeo, openDoorInteriorMat);
            interiorBox.position.set(wx, 1.66, frontZ + 0.065);
            bGroup.add(interiorBox);

            const leftPivot = new THREE.Group();
            leftPivot.position.set(wx - 1.24, 1.65, frontZ + 0.14);
            leftPivot.rotation.y = -(0.86 + (buildingSeedIdx % 3) * 0.18);
            const leftLeaf = new THREE.Mesh(doorLeafGeo, doorMat);
            leftLeaf.position.set(0.59, 0, 0);
            const handleL = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 6, 6)), brassHardwareMat);
            handleL.position.set(1.05, -0.08, 0.08);
            leftPivot.add(leftLeaf, handleL);

            const rightPivot = new THREE.Group();
            rightPivot.position.set(wx + 1.24, 1.65, frontZ + 0.14);
            rightPivot.rotation.y = 0.78 + (buildingSeedIdx % 2) * 0.24;
            const rightLeaf = new THREE.Mesh(doorLeafGeo, doorMat);
            rightLeaf.position.set(-0.59, 0, 0);
            const handleR = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 6, 6)), brassHardwareMat);
            handleR.position.set(-1.05, -0.08, 0.08);
            rightPivot.add(rightLeaf, handleR);

            bGroup.add(leftPivot, rightPivot);
          } else {
            const door = new THREE.Mesh(doorGeo, doorMat);
            door.position.set(wx, 1.65, frontZ + 0.09);
            bGroup.add(door);
          }
        } else {
          const useShop = f === 0 && isCommercialGround;
          const isOpenSash = !useShop && (buildingSeedIdx + f * 3 + c) % 3 !== 0;
          const recess = new THREE.Mesh(winRecessGeo, windowRecessMat);
          recess.position.set(wx, fy, frontZ + WIN_RECESS_Z);
          const win = new THREE.Mesh(
            winGeo,
            useShop ? winShopMat : isOpenSash ? winOpenMat : winArchedMat
          );
          win.position.set(wx, fy, frontZ + WIN_GLASS_Z);

          // Projecting 3D Stone Sill, Side Jambs, Lintel & Carved Keystone (all >= FACADE_MIN_PROUD)
          const sill = new THREE.Mesh(winSillGeo, trimStoneMat);
          sill.position.set(wx, fy - 1.32, frontZ + WIN_SILL_Z);
          const jambL = new THREE.Mesh(winJambGeo, trimStoneMat);
          jambL.position.set(wx - 0.94, fy, frontZ + WIN_JAMB_Z);
          const jambR = new THREE.Mesh(winJambGeo, trimStoneMat);
          jambR.position.set(wx + 0.94, fy, frontZ + WIN_JAMB_Z);
          const lintel = new THREE.Mesh(winLintelGeo, trimStoneMat);
          lintel.position.set(wx, fy + 1.36, frontZ + WIN_LINTEL_Z);
          const keystone = new THREE.Mesh(winKeystoneGeo, trimStoneMat);
          keystone.position.set(wx, fy + 1.44, frontZ + WIN_KEYSTONE_Z);
          bGroup.add(recess, win, sill, jambL, jambR, lintel, keystone);

          // Flower boxes on selected hotel/villa upper sills
          if (f === 1 && (isCriterion || isQueens || spec.title.includes('Villa')) && c % 2 === 1) {
            const pBox = new THREE.Mesh(windowPlanterGeo, verandahJoineryMat);
            pBox.position.set(wx, fy - 1.15, frontZ + 0.24);
            const leaves = new THREE.Mesh(track(new THREE.BoxGeometry(1.56, 0.22, 0.26)), planterLeafMat);
            leaves.position.set(wx, fy - 0.98, frontZ + 0.24);
            const blooms = new THREE.Mesh(track(new THREE.BoxGeometry(1.12, 0.1, 0.18)), flowerRedMat);
            blooms.position.set(wx, fy - 0.87, frontZ + 0.26);
            bGroup.add(pBox, leaves, blooms);
          }

          // Alternating Triangular & Classical Pediments above Piano Nobile windows
          if (f === 1 && (isBankNSW || isOperaHouse || isCriterion) && c % 2 === 0) {
            const wPed = new THREE.Mesh(triWinPedGeo, trimStoneMat);
            wPed.position.set(wx, fy + 1.68, frontZ + 0.15);
            bGroup.add(wPed);
          }
        }
      }
    }

    // -------------------------------------------------------------------------
    // Landmark-Specific Historical Features
    // -------------------------------------------------------------------------
    if (spec.variant === 'clocktower-civic') {
      // Chief Post Office (1884): Multi-stage limestone clocktower with illuminated Roman dial & live hands
      const tower = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 7.6, 4.6)), limestoneMat);
      tower.position.set(0, facadeTopY + 3.8, frontZ - 3.6);
      tower.castShadow = true;
      const towerBelt = new THREE.Mesh(track(new THREE.BoxGeometry(5.1, 0.35, 5.1)), trimStoneMat);
      towerBelt.position.set(0, facadeTopY + 3.1, frontZ - 3.6);
      const towerCornice = new THREE.Mesh(track(new THREE.BoxGeometry(5.3, 0.42, 5.3)), trimStoneMat);
      towerCornice.position.set(0, facadeTopY + 7.55, frontZ - 3.6);

      const faceMat = track(
        new THREE.MeshStandardMaterial({
          map: textures.clockFace,
          roughness: 0.35,
          emissive: new THREE.Color(0xffdfa3),
          emissiveIntensity: 0.15,
        })
      );
      const clockRim = new THREE.Mesh(
        track(new THREE.TorusGeometry(1.22, 0.12, 8, 24)),
        trimStoneMat
      );
      clockRim.position.set(0, facadeTopY + 5.35, frontZ - 1.24);
      const clockDial = new THREE.Mesh(track(new THREE.CircleGeometry(1.16, 24)), faceMat);
      clockDial.position.set(0, facadeTopY + 5.35, frontZ - 1.22);

      // Live rotating hour & minute clock hands (each >= 4.5 cm proud of previous layer)
      const hourPivot = new THREE.Group();
      hourPivot.position.set(0, facadeTopY + 5.35, frontZ - 1.16);
      const hourBlade = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.62, 0.03)), wroughtIronMat);
      hourBlade.position.y = 0.26;
      hourPivot.add(hourBlade);

      const minutePivot = new THREE.Group();
      minutePivot.position.set(0, facadeTopY + 5.35, frontZ - 1.10);
      const minuteBlade = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.92, 0.03)), wroughtIronMat);
      minuteBlade.position.y = 0.40;
      minutePivot.add(minuteBlade);

      clockHands.push({ hour: hourPivot, minute: minutePivot, faceMat });

      const spire = new THREE.Mesh(track(new THREE.ConeGeometry(3.45, 3.8, 4)), ironRoofMat);
      spire.rotation.y = Math.PI / 4;
      spire.position.set(0, facadeTopY + 9.5, frontZ - 3.6);

      // 4 Tower corner pinnacles
      const pinGeo = track(new THREE.CylinderGeometry(0.14, 0.24, 0.95, 8));
      [-2.1, 2.1].forEach((px) => {
        [-2.1, 2.1].forEach((pz) => {
          const pin = new THREE.Mesh(pinGeo, trimStoneMat);
          pin.position.set(px, facadeTopY + 8.15, frontZ - 3.6 + pz);
          bGroup.add(pin);
        });
      });
      bGroup.add(tower, towerBelt, towerCornice, clockRim, clockDial, hourPivot, minutePivot, spire);
    }

    if (isOperaHouse) {
      // Oamaru Opera House (1907): Edwardian Baroque curved central pediment + sheltered street verandah
      const archCurve = new THREE.Shape();
      archCurve.moveTo(-4.8, 0);
      archCurve.quadraticCurveTo(0, 3.4, 4.8, 0);
      archCurve.closePath();
      const baroquePed = new THREE.Mesh(
        track(new THREE.ExtrudeGeometry(archCurve, { depth: 0.6, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08 })),
        trimStoneMat
      );
      baroquePed.position.set(0, facadeTopY + 1.94, frontZ - 0.35);
      bGroup.add(baroquePed);

      const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(spec.w * 0.92, 0.16, 3.1)), ironRoofMat);
      canopy.position.set(0, floorH + 0.05, frontZ + 1.5);
      canopy.rotation.x = 0.12;
      const valance = new THREE.Mesh(track(new THREE.PlaneGeometry(spec.w * 0.92, 0.65)), ironLaceGreenMat);
      valance.position.set(0, floorH - 0.42, frontZ + 3.0);
      bGroup.add(canopy, valance);
    } else if (spec.variant === 'corinthian-temple' || spec.variant === 'portico-palazzo') {
      const pedShape = new THREE.Shape();
      const pw = Math.min(spec.w * 0.6, 10.6);
      pedShape.moveTo(-pw * 0.5, 0);
      pedShape.lineTo(pw * 0.5, 0);
      pedShape.lineTo(0, 2.45);
      pedShape.closePath();
      const pedBaseY = hasBalustrade ? facadeTopY + 1.94 : facadeTopY + 1.72;
      const ped = new THREE.Mesh(
        track(new THREE.ExtrudeGeometry(pedShape, { depth: 0.58, bevelEnabled: false })),
        trimStoneMat
      );
      ped.position.set(0, pedBaseY, frontZ - 0.36);
      bGroup.add(ped);

      const urnGeo = track(new THREE.CylinderGeometry(0.25, 0.14, 0.78, 12));
      [-spec.w * 0.44, -spec.w * 0.22, 0, spec.w * 0.22, spec.w * 0.44].forEach((ux, idx) => {
        const urn = new THREE.Mesh(urnGeo, trimStoneMat);
        urn.position.set(ux, pedBaseY + (idx === 2 ? 2.7 : 0.46), frontZ - 0.08);
        bGroup.add(urn);
      });

      if (spec.variant === 'portico-palazzo') {
        const stepMinLocalY = Math.min(
          localGroundY(-4.3, frontZ + 2.55),
          localGroundY(4.3, frontZ + 2.55),
          localGroundY(-4.3, frontZ - 0.15),
          localGroundY(4.3, frontZ - 0.15),
          localGroundY(0, frontZ + 1.2)
        );
        const stepBotLocal = Math.min(-0.12, stepMinLocalY - 0.35);
        const stepH = 0.78 - stepBotLocal;
        const steps = new THREE.Mesh(track(new THREE.BoxGeometry(8.8, stepH, 2.8)), rusticatedMat);
        steps.position.set(0, stepBotLocal + stepH * 0.5, frontZ + 1.2);
        steps.userData.surfaceLabel = 'steps';
        walkableMeshes.push(steps);
        const porticoRoof = new THREE.Mesh(track(new THREE.BoxGeometry(8.6, 0.5, 2.4)), trimStoneMat);
        porticoRoof.position.set(0, totalH - 0.15, frontZ + 1.05);
        bGroup.add(steps, porticoRoof);
      }
    }

    if (spec.variant === 'grain-hoist') {
      const pedShape = new THREE.Shape();
      pedShape.moveTo(-4.6, 0);
      pedShape.lineTo(4.6, 0);
      pedShape.lineTo(0, 2.55);
      pedShape.closePath();
      const ped = new THREE.Mesh(
        track(new THREE.ExtrudeGeometry(pedShape, { depth: 0.5, bevelEnabled: false })),
        trimStoneMat
      );
      ped.position.set(0, facadeTopY + 1.72, frontZ - 0.3);
      bGroup.add(ped);

      const hoistBeam = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.26, 2.4)), wroughtIronMat);
      hoistBeam.position.set(0, facadeTopY + 1.35, frontZ + 1.0);
      const pulley = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.045, 6, 12)), wroughtIronMat);
      pulley.rotation.y = Math.PI / 2;
      pulley.position.set(0, facadeTopY + 1.05, frontZ + 1.85);
      const chainDrop = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 6)), wroughtIronMat);
      chainDrop.position.set(0, facadeTopY + 0.3, frontZ + 1.85);
      bGroup.add(hoistBeam, pulley, chainDrop);
    }

    if (spec.variant === 'venetian-gothic') {
      const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.08, 6.2, 8)), wroughtIronMat);
      pole.position.set(0, facadeTopY + 4.3, frontZ - 0.5);
      const flag = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.8, 1.0, 0.05)),
        track(new THREE.MeshStandardMaterial({ color: 0x1d3f6e, roughness: 0.8 }))
      );
      flag.position.set(0.9, facadeTopY + 6.6, frontZ - 0.5);
      bGroup.add(pole, flag);
    }

    if (spec.variant === 'italianate-verandah') {
      const vDepth = 3.35;
      const vZ = spec.d * 0.5 + vDepth * 0.5;
      const balconyFloor = new THREE.Mesh(track(new THREE.BoxGeometry(spec.w, 0.16, vDepth)), verandahJoineryMat);
      balconyFloor.position.set(0, floorH - 0.15, vZ);
      balconyFloor.castShadow = true;
      bGroup.add(balconyFloor);

      const balconyRoof = new THREE.Mesh(track(new THREE.BoxGeometry(spec.w, 0.12, vDepth + 0.22)), roofMat);
      balconyRoof.position.set(0, floorH * 2 - 0.25, vZ);
      balconyRoof.rotation.x = 0.14;
      bGroup.add(balconyRoof);

      const postTopY = floorH * 2 - 0.2;
      const postPlinthGeo = track(new THREE.CylinderGeometry(0.095, 0.11, 0.08, 10));
      for (let i = 0; i < 6; i++) {
        const px = -spec.w * 0.46 + (i / 5) * (spec.w * 0.92);
        const pz = spec.d * 0.5 + vDepth - 0.2;
        const footY = localGroundY(px, pz);
        const postH = Math.max(1.5, postTopY - footY);
        const post = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.056, 0.078, postH, 10)),
          verandahJoineryMat
        );
        post.position.set(px, footY + postH * 0.5, pz);
        post.castShadow = true;
        const postPlinth = new THREE.Mesh(postPlinthGeo, verandahJoineryMat);
        postPlinth.position.set(px, footY + 0.04, pz);
        bGroup.add(post, postPlinth);

        // Decorative spandrel brackets inside verandah eaves (from photo 1 & 2)
        const brk = new THREE.Mesh(spandrelGeo, verandahJoineryMat);
        brk.position.set(px, floorH - 0.45, spec.d * 0.5 + vDepth - 0.45);
        brk.rotation.x = Math.PI / 4;
        bGroup.add(brk);
      }

      // U-008 + U-025: Shared Balcony Balustrade Builder — front rail + both open side returns + corner/return posts + handrails
      const balH = 0.98;
      const balY = floorH + 0.36;
      const railInset = 0.08;
      const railFrontZ = frontZ + vDepth - railInset; // +3.27 m from frontZ, 6.4 cm clear in front of verandah posts
      const railSideX = spec.w * 0.5 - railInset;
      const returnStartZ = frontZ + 0.18; // clears corner quoins (frontZ + 0.14) and >= 18 cm proud of wall
      const frontRailW = spec.w - railInset * 2;
      const sideRailLen = railFrontZ - returnStartZ;

      const laceBalustrade = new THREE.Mesh(track(new THREE.PlaneGeometry(frontRailW, balH)), verandahLaceMat);
      laceBalustrade.position.set(0, balY, railFrontZ);
      bGroup.add(laceBalustrade);

      const makeSideLaceGeo = () => {
        const g = track(new THREE.PlaneGeometry(sideRailLen, balH));
        const uv = g.attributes.uv;
        const uScale = sideRailLen / frontRailW;
        for (let i = 0; i < uv.count; i++) {
          uv.setX(i, uv.getX(i) * uScale);
        }
        uv.needsUpdate = true;
        return g;
      };
      const sideLaceGeo = makeSideLaceGeo();
      [-1, 1].forEach((sideSign) => {
        const sideRail = new THREE.Mesh(sideLaceGeo, verandahLaceMat);
        sideRail.position.set(sideSign * railSideX, balY, returnStartZ + sideRailLen * 0.5);
        sideRail.rotation.y = sideSign * (Math.PI / 2);
        bGroup.add(sideRail);
      });

      // Corner & wall-return cast-iron newel posts + top handrails along front and both side ends
      const newelGeo = track(new THREE.BoxGeometry(0.09, balH + 0.06, 0.09));
      const finialGeo = track(new THREE.SphereGeometry(0.06, 8, 6));
      [railFrontZ, returnStartZ].forEach((nz) => {
        [-railSideX, railSideX].forEach((nx) => {
          const newel = new THREE.Mesh(newelGeo, verandahJoineryMat);
          newel.position.set(nx, balY + 0.02, nz);
          const finial = new THREE.Mesh(finialGeo, verandahJoineryMat);
          finial.position.set(nx, balY + balH * 0.5 + 0.09, nz);
          bGroup.add(newel, finial);
        });
      });
      const frontTopRail = new THREE.Mesh(
        track(new THREE.BoxGeometry(frontRailW + 0.09, 0.06, 0.08)),
        verandahJoineryMat
      );
      frontTopRail.position.set(0, balY + balH * 0.5 + 0.01, railFrontZ);
      const sideTopRailGeo = track(new THREE.BoxGeometry(0.08, 0.06, sideRailLen + 0.09));
      [-railSideX, railSideX].forEach((nx) => {
        const sideTopRail = new THREE.Mesh(sideTopRailGeo, verandahJoineryMat);
        sideTopRail.position.set(nx, balY + balH * 0.5 + 0.01, returnStartZ + sideRailLen * 0.5);
        bGroup.add(sideTopRail);
      });
      bGroup.add(frontTopRail);

      const lowerFriezeLace = new THREE.Mesh(track(new THREE.PlaneGeometry(spec.w, 0.54)), verandahLaceMat);
      lowerFriezeLace.position.set(0, floorH - 0.48, railFrontZ);
      bGroup.add(lowerFriezeLace);

      // Slanted Striped Canvas Shop Sun-Blind along lower verandah bay (photo 1 & 3)
      const awning = new THREE.Mesh(track(new THREE.PlaneGeometry(spec.w * 0.52, 1.35)), awningMat);
      awning.position.set(-spec.w * 0.18, floorH - 0.92, spec.d * 0.5 + vDepth + 0.26);
      awning.rotation.x = 0.46;
      bGroup.add(awning);

      // Rooftop Verandah Cresting Signboard (M. SKINNER / BROWNLEES photo 1 & 2)
      const shortTitle = spec.title.split(' ')[0] + (spec.title.includes('&') ? ' & Co.' : '');
      const roofSignTex = textures.createSignTexture(shortTitle, spec.subtitle, '#1b1a18', '#f0e7d4', 'roofsign');
      const roofSignMat = track(new THREE.MeshStandardMaterial({ map: roofSignTex, roughness: 0.62 }));
      const roofSign = new THREE.Mesh(track(new THREE.BoxGeometry(spec.w * 0.36, 0.72, 0.12)), roofSignMat);
      roofSign.position.set(spec.w * 0.2, floorH * 2 + 0.08, spec.d * 0.5 + vDepth - 0.28);
      bGroup.add(roofSign);

      if (isCriterion) {
        // Criterion Hotel (1877): Central ornate scrollwork tympanum seated cleanly atop balustrade parapet!
        const tympCurve = new THREE.Shape();
        tympCurve.moveTo(-4.4, 0);
        tympCurve.quadraticCurveTo(0, 2.55, 4.4, 0);
        tympCurve.closePath();
        const tympanum = new THREE.Mesh(
          track(new THREE.ExtrudeGeometry(tympCurve, { depth: 0.48, bevelEnabled: false })),
          trimStoneMat
        );
        tympanum.position.set(0, facadeTopY + 1.94, frontZ - 0.25);
        bGroup.add(tympanum);
      }
    } else if (isCommercialGround && !isOperaHouse) {
      // Single-Storey Corrugated-Iron Footpath Verandah with Slender Cast-Iron Posts & Sun-Blinds (photo 1 & 2)
      const vDepth = 3.3;
      const vZ = spec.d * 0.5 + vDepth * 0.5;
      const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(spec.w, 0.12, vDepth + 0.18)), roofMat);
      canopy.position.set(0, floorH + 0.04, vZ);
      canopy.rotation.x = 0.12;
      canopy.castShadow = true;
      bGroup.add(canopy);

      const postTopY = floorH - 0.1;
      const postPlinthGeo = track(new THREE.CylinderGeometry(0.088, 0.102, 0.08, 8));
      for (let i = 0; i < 5; i++) {
        const px = -spec.w * 0.45 + (i / 4) * (spec.w * 0.9);
        const pz = spec.d * 0.5 + vDepth - 0.18;
        const footY = localGroundY(px, pz);
        const postH = Math.max(1.5, postTopY - footY);
        const post = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.052, 0.07, postH, 8)),
          verandahJoineryMat
        );
        post.position.set(px, footY + postH * 0.5, pz);
        post.castShadow = true;
        const postPlinth = new THREE.Mesh(postPlinthGeo, verandahJoineryMat);
        postPlinth.position.set(px, footY + 0.04, pz);
        bGroup.add(post, postPlinth);

        const brk = new THREE.Mesh(spandrelGeo, verandahJoineryMat);
        brk.position.set(px, floorH - 0.42, spec.d * 0.5 + vDepth - 0.42);
        brk.rotation.x = Math.PI / 4;
        bGroup.add(brk);
      }
      const valance = new THREE.Mesh(track(new THREE.PlaneGeometry(spec.w, 0.56)), verandahLaceMat);
      valance.position.set(0, floorH - 0.44, spec.d * 0.5 + vDepth - 0.06);
      const blind = new THREE.Mesh(track(new THREE.PlaneGeometry(spec.w * 0.44, 1.3)), awningMat);
      blind.position.set(spec.w * 0.22, floorH - 0.88, spec.d * 0.5 + vDepth + 0.24);
      blind.rotation.x = 0.45;
      bGroup.add(valance, blind);
    }

    // Hanging Wrought-Iron Corner Gas Lanterns on Notable Corners (photo 3)
    if (isCriterion || isBankNSW || isQueens) {
      const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.08, 1.1)), wroughtIronMat);
      arm.position.set(spec.w * 0.46, floorH - 0.25, frontZ + 0.52);
      const lGlowMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xffe6ad,
          emissive: new THREE.Color(0xffb448),
          emissiveIntensity: 0.4,
          roughness: 0.2,
        })
      );
      cornerLanternGlowMats.push(lGlowMat);
      const lCage = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.14, 0.42, 6)), lGlowMat);
      lCage.position.set(spec.w * 0.46, floorH - 0.52, frontZ + 0.96);
      const lCap = new THREE.Mesh(track(new THREE.ConeGeometry(0.26, 0.18, 6)), wroughtIronMat);
      lCap.position.set(spec.w * 0.46, floorH - 0.26, frontZ + 0.96);
      bGroup.add(arm, lCage, lCap);
    }

    // Period Signage placed in the reserved entablature frieze above column capitals & canopies (back embedded -2 cm, front +14 cm)
    const signTex = textures.createSignTexture(
      spec.title,
      spec.subtitle,
      spec.signBg,
      '#e6c57a',
      spec.signStyle ?? 'goldleaf'
    );
    const signMat = track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.65 }));
    const signW = spec.signStyle === 'ghost' ? spec.w * 0.82 : spec.w * 0.74;
    const signH = spec.signStyle === 'ghost' ? 1.44 : 1.24;
    const signY = totalH + 0.98;
    const signBoard = new THREE.Mesh(track(new THREE.BoxGeometry(signW, signH, 0.16)), signMat);
    signBoard.position.set(0, signY, frontZ + 0.06);
    bGroup.add(signBoard);

    // 1914 Commercial Clutter: Projecting Verandah Blade Trade Signs, Sidewalk A-Frames & Market Crates
    if (isCommercialGround || isQueens || isIndustrial) {
      // Double-sided hanging trade blade sign projecting over footpath
      const bladeSide = buildingSeedIdx % 2 === 0 ? -1 : 1;
      const bladeX = bladeSide * spec.w * 0.28;
      const bArm = new THREE.Mesh(bladeArmGeo, wroughtIronMat);
      bArm.position.set(bladeX, floorH - 0.56, frontZ + 0.72);
      const bPanel = new THREE.Mesh(
        bladePanelGeo,
        bladeSignMats[buildingSeedIdx % bladeSignMats.length]
      );
      bPanel.position.set(bladeX, floorH - 0.88, frontZ + 0.82);
      bPanel.castShadow = true;
      bGroup.add(bArm, bPanel);

      // Sidewalk A-frame advertising sandwich board seated cleanly on top of footpath
      const abX = -bladeSide * (spec.w * 0.24);
      const abZ = frontZ + 1.65;
      const abGroundY = Math.min(
        localGroundY(abX, abZ),
        localGroundY(abX - 0.3, abZ - 0.2),
        localGroundY(abX + 0.3, abZ + 0.2)
      );
      const abGroup = new THREE.Group();
      abGroup.position.set(abX, abGroundY + 0.54, abZ);
      abGroup.rotation.y = bladeSide * 0.24;
      const abMat = aboardSignMats[buildingSeedIdx % aboardSignMats.length];
      const legF = new THREE.Mesh(aboardFaceGeo, abMat);
      legF.rotation.x = -0.24;
      legF.position.z = 0.14;
      legF.castShadow = true;
      const legB = new THREE.Mesh(aboardFaceGeo, abMat);
      legB.rotation.x = 0.24;
      legB.position.z = -0.14;
      abGroup.add(legF, legB);
      bGroup.add(abGroup);

      // Market display crates & flour/grain sacks hugging building plinth at local ground level
      const crateX = -spec.w * 0.34;
      const crateZ = frontZ + 0.55;
      const crateGroundY = Math.min(
        localGroundY(crateX, crateZ),
        localGroundY(crateX + 0.35, crateZ + 0.28),
        localGroundY(crateX - 0.35, crateZ - 0.28)
      );
      const crateL = new THREE.Mesh(crateSmallGeo, crateWoodMat);
      crateL.position.set(crateX, crateGroundY + 0.28, crateZ);
      crateL.rotation.y = 0.18;
      crateL.castShadow = true;
      const sackGroundY = Math.min(
        localGroundY(crateX + 0.65, frontZ + 0.52),
        localGroundY(crateX + 0.9, frontZ + 0.72)
      );
      const sack = new THREE.Mesh(sackGeo, sackBurlapMat);
      sack.position.set(crateX + 0.65, sackGroundY + 0.36, frontZ + 0.52);
      sack.rotation.z = 0.14;
      bGroup.add(crateL, sack);

      // Barber pole outside Queen's Hotel / Criterion arcade
      if (isQueens && buildingSeedIdx % 2 === 1) {
        const poleY = localGroundY(spec.w * 0.42, frontZ + 0.24);
        const poleShaft = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.09, 0.09, 1.35, 10)),
          track(new THREE.MeshStandardMaterial({ color: 0xab2424, roughness: 0.4 }))
        );
        poleShaft.position.set(spec.w * 0.42, poleY + 1.65, frontZ + 0.24);
        const poleRing = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.105, 0.105, 0.42, 10)),
          track(new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.4 }))
        );
        poleRing.position.set(spec.w * 0.42, poleY + 1.65, frontZ + 0.24);
        const poleCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 8, 8)), brassHardwareMat);
        poleCap.position.set(spec.w * 0.42, poleY + 2.35, frontZ + 0.24);
        bGroup.add(poleShaft, poleRing, poleCap);
      }
    }

    // Civic Handbill / Playbill Noticeboards near Opera House, Post Office & Harbour Board (clear of round columns; poster +5 cm proud of frame)
    if (isOperaHouse || spec.variant === 'clocktower-civic' || isUnion) {
      const kioskX = spec.w * 0.28;
      const kioskZ = frontZ + 0.78;
      const kioskY = localGroundY(kioskX, kioskZ);
      const kioskFrame = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 1.45, 0.16)), verandahJoineryMat);
      kioskFrame.position.set(kioskX, kioskY + 1.55, kioskZ);
      const kioskFace = new THREE.Mesh(track(new THREE.PlaneGeometry(2.42, 1.24)), posterBoardMat);
      kioskFace.position.set(kioskX, kioskY + 1.55, kioskZ + 0.13);
      const kPostGeo = track(new THREE.BoxGeometry(0.1, 1.55, 0.1));
      [-1.12, 1.12].forEach((ox) => {
        const kp = new THREE.Mesh(kPostGeo, verandahJoineryMat);
        kp.position.set(kioskX + ox, kioskY + 0.78, kioskZ);
        bGroup.add(kp);
      });
      bGroup.add(kioskFrame, kioskFace);
    }

    worldFootprintEntries.push({
      id: `building-${buildingSeedIdx}-${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`,
      title: spec.title,
      kind: 'building',
      x: spec.x,
      z: spec.z,
      width: spec.w,
      depth: spec.d,
      yaw: bYaw,
      group: bGroup,
    });

    // C-116 (plans/visuals/OVERHAUL.md §4): inside the proof-of-concept block the stone and render
    // materials come from the material library (one whitestone family, world-scaled courses).
    if (isInOverhaulPocBlock(spec.x, spec.z)) {
      pocSwappedMeshMaterials += applyLibraryMaterials(bGroup, pocLegacyRemap, materialLibrary);
      pocBuildings.push(spec.title);
    }

    buildingSeedIdx += 1;
    bGroup.userData.subject = spec.title;
    group.add(bGroup);
  };

  // C-116: legacy stone and render materials -> library tokens (proof-of-concept block only).
  const pocLegacyRemap = new Map<THREE.Material, MaterialToken>([
    [limestoneMat, 'whitestone.ashlar'],
    [weatheredLimestoneMat, 'whitestone.weathered'],
    [rusticatedMat, 'whitestone.rusticated'],
    [trimStoneMat, 'whitestone.dressed'],
    [creamRenderMat, 'render.cream'],
    [darkCreamRenderMat, 'render.darkCream'],
    [fawnRenderMat, 'render.fawn'],
  ]);
  const pocBuildings: string[] = [];
  let pocSwappedMeshMaterials = 0;

  buildings.forEach(buildHistoricalFacade);

  // C-122: single-storey veranda shopfronts in the collider-safe gaps on Thames St (shopfrontPlan.ts).
  {
    const shopfronts = buildVerandaShopfronts({
      library: materialLibrary,
      glass: shopfrontWinMat,
      groundAt: getRenderedGroundHeight,
    });
    disposables.push(shopfronts);
    group.add(shopfronts.group);
    shopfronts.footprints.forEach((f) => {
      worldFootprintEntries.push({ ...f, kind: 'structure', yaw: 0, group: shopfronts.group });
    });
  }

  tagKind(group, 'buildings');

  // ---------------------------------------------------------------------------
  // 4b. Cape Wanbrow Signal Station (H-045 / A-028) & Arthur's Standpipe
  // ---------------------------------------------------------------------------
  // Arthur's Garage Radiator Water Standpipe (Harbour St North kerb near Union Bank)
  {
    const spPl = sampleFootprintGround(RADIATOR_STANDPIPE.x, RADIATOR_STANDPIPE.z + 0.26, 1.32, 1.26, 0, 0.35);
    const spGroup = new THREE.Group();
    const spy = spPl.floorY;
    spGroup.position.set(RADIATOR_STANDPIPE.x, spy, RADIATOR_STANDPIPE.z);
    const spBotLocal = spPl.minGroundY - 0.35 - spy;
    const spBaseH = 0.04 - spBotLocal;
    const spApron = new THREE.Mesh(track(new THREE.BoxGeometry(1.34, spBaseH, 1.28)), trimStoneMat);
    spApron.position.set(0, spBotLocal + spBaseH * 0.5, 0.26);
    spApron.receiveShadow = true;
    const castGreenMat = track(new THREE.MeshStandardMaterial({ color: 0x1c4a32, roughness: 0.55, metalness: 0.35 }));
    const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.14, 1.38, 10)), castGreenMat);
    col.position.y = 0.69;
    col.castShadow = true;
    const cap = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 10, 8)), brassHardwareMat);
    cap.position.y = 1.4;
    const valveWheel = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.02, 6, 12)), brassHardwareMat);
    valveWheel.position.set(0.14, 1.08, 0);
    valveWheel.rotation.y = Math.PI / 2;
    const spout = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.03, 6, 12, Math.PI)), brassHardwareMat);
    spout.position.set(0, 1.15, 0.22);
    spout.rotation.y = Math.PI / 2;
    // Hollow timber trough: base plus four walls, water lying 6 cm below the rim (13 Dec playtest: the water was
    // a solid box standing 1 cm proud of a solid trough, so it read as a raised slab of glass).
    const troughFrame = new THREE.Group();
    troughFrame.position.set(0, 0, 0.55);
    const tBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.08, 0.52)), crateWoodMat);
    tBase.position.y = 0.04;
    const tSideGeo = track(new THREE.BoxGeometry(1.1, 0.34, 0.06));
    const tEndGeo = track(new THREE.BoxGeometry(0.06, 0.34, 0.4));
    const tFront = new THREE.Mesh(tSideGeo, crateWoodMat);
    tFront.position.set(0, 0.17, 0.23);
    const tBack = new THREE.Mesh(tSideGeo, crateWoodMat);
    tBack.position.set(0, 0.17, -0.23);
    const tEndL = new THREE.Mesh(tEndGeo, crateWoodMat);
    tEndL.position.set(-0.52, 0.17, 0);
    const tEndR = new THREE.Mesh(tEndGeo, crateWoodMat);
    tEndR.position.set(0.52, 0.17, 0);
    [tBase, tFront, tBack, tEndL, tEndR].forEach((m) => {
      m.castShadow = true;
      troughFrame.add(m);
    });
    const troughWaterMat = track(
      new THREE.MeshStandardMaterial({ color: 0x23404a, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88 })
    );
    const troughWater = new THREE.Mesh(track(new THREE.PlaneGeometry(0.98, 0.4)), troughWaterMat);
    troughWater.rotation.x = -Math.PI / 2;
    troughWater.position.set(0, 0.28, 0.55);
    const spSignTex = textures.createVintageAdTexture('WATER', 'Radiators · Standpipe', '#193b29', '#f6eee0', '#dfc074', 'aboard');
    const spSignMat = track(new THREE.MeshStandardMaterial({ map: spSignTex, roughness: 0.6 }));
    const spSign = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.44, 0.05)), spSignMat);
    spSign.position.set(0, 1.78, 0);
    const spPost = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6)), wroughtIronMat);
    spPost.position.set(0, 1.54, 0);
    spGroup.add(spApron, col, cap, valveWheel, spout, troughFrame, troughWater, spSign, spPost);
    group.add(spGroup);
    worldFootprintEntries.push({
      id: 'standpipe-arthur',
      title: "Arthur's Radiator Standpipe",
      kind: 'structure',
      x: RADIATOR_STANDPIPE.x,
      z: RADIATOR_STANDPIPE.z + 0.26,
      width: 1.24,
      depth: 1.18,
      yaw: 0,
      group: spGroup,
    });
  }

  // Cape Wanbrow Signal Station (42, 174) — Timber Signal Hut, Flag Shed & Tall Signal Flagstaff (H-045 / A-028, Culture Waitaki acc. 1930P)
  {
    const wbWallMat = track(
      new THREE.MeshStandardMaterial({
        map: textures.weatherboard,
        color: 0xe6dac0,
        roughness: 0.84,
      })
    );
    const trimGreenMat = track(new THREE.MeshStandardMaterial({ color: 0x264431, roughness: 0.72 }));
    const doorRedMat = track(new THREE.MeshStandardMaterial({ color: 0x6f2620, roughness: 0.68 }));
    const signalRoofMat = track(
      new THREE.MeshStandardMaterial({
        map: textures.corrugatedIron,
        color: 0x7b3b30,
        roughness: 0.66,
        metalness: 0.16,
      })
    );
    const flagShedRoofMat = track(
      new THREE.MeshStandardMaterial({
        map: textures.corrugatedIron,
        color: 0x8b9094,
        roughness: 0.64,
        metalness: 0.22,
      })
    );
    const sparMat = track(new THREE.MeshStandardMaterial({ color: 0xede6d8, roughness: 0.72 }));

    const buildGableRoof = (w: number, d: number, rise: number, overhang: number, mat: THREE.Material): THREE.Mesh => {
      const hw = w * 0.5 + overhang;
      const shape = new THREE.Shape();
      shape.moveTo(-hw, 0);
      shape.lineTo(hw, 0);
      shape.lineTo(0, rise);
      shape.closePath();
      const roofGeo = track(
        new THREE.ExtrudeGeometry(shape, { depth: d + overhang * 2, bevelEnabled: false })
      );
      roofGeo.translate(0, 0, -(d * 0.5 + overhang));
      const mesh = new THREE.Mesh(roofGeo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    // 1. Small Timber Harbour Signal Hut at (42, 174), harbour window oriented northwest/north toward harbour & breakwater
    const hutW = 4.6;
    const hutD = 4.0;
    const hutH = 2.75;
    const hutYaw = Math.PI * 0.88;
    const hutPl = sampleFootprintGround(42, 174, hutW + 0.3, hutD + 0.3, hutYaw, 0.6);
    const hutGroup = new THREE.Group();
    hutGroup.position.set(42, hutPl.floorY, 174);
    hutGroup.rotation.y = hutYaw;

    const hutFoundTop = 0.16;
    const hutFoundBot = hutPl.minGroundY - hutPl.margin - hutPl.floorY;
    const hutFoundH = Math.max(0.75, hutFoundTop - hutFoundBot);
    const hutPlinth = new THREE.Mesh(
      track(new THREE.BoxGeometry(hutW + 0.34, hutFoundH, hutD + 0.34)),
      rusticatedMat
    );
    hutPlinth.position.y = hutFoundBot + hutFoundH * 0.5;
    hutPlinth.receiveShadow = true;
    hutPlinth.castShadow = true;

    const hutBody = new THREE.Mesh(track(new THREE.BoxGeometry(hutW, hutH, hutD)), wbWallMat);
    hutBody.position.y = hutH * 0.5;
    hutBody.castShadow = true;
    hutBody.receiveShadow = true;

    const hutRoof = buildGableRoof(hutW, hutD, 1.35, 0.34, signalRoofMat);
    hutRoof.position.y = hutH - 0.02;

    const stovepipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.13, 1.45, 8)), wroughtIronMat);
    stovepipe.position.set(-hutW * 0.25, hutH + 1.05, -hutD * 0.18);
    stovepipe.castShadow = true;
    const stoveCap = new THREE.Mesh(track(new THREE.ConeGeometry(0.22, 0.14, 8)), wroughtIronMat);
    stoveCap.position.set(-hutW * 0.25, hutH + 1.82, -hutD * 0.18);

    // Corner timber trim battens (H-031 dark green trim)
    [-hutW * 0.5, hutW * 0.5].forEach((cx) => {
      [-hutD * 0.5, hutD * 0.5].forEach((cz) => {
        const batten = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, hutH + 0.04, 0.16)), trimGreenMat);
        batten.position.set(cx, hutH * 0.5, cz);
        hutGroup.add(batten);
      });
    });

    // Harbour-facing NW lookout window bay (+z local faces NW/harbour when yaw ~ 0.88*PI)
    const lookoutFrame = new THREE.Mesh(track(new THREE.BoxGeometry(2.35, 1.25, 0.12)), trimGreenMat);
    lookoutFrame.position.set(0, 1.56, hutD * 0.5 + 0.02); // front +0.08 m
    const lookoutGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(2.05, 0.98)), openWinMat);
    lookoutGlass.position.set(0, 1.56, hutD * 0.5 + 0.13); // +0.05 m proud of frame (> DEPTH_STEP_250M)
    const lookoutSill = new THREE.Mesh(track(new THREE.BoxGeometry(2.5, 0.12, 0.26)), trimGreenMat);
    lookoutSill.position.set(0, 0.9, hutD * 0.5 + 0.12);

    // Side sash window facing approach climb (-x local)
    const sideFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 1.1, 1.3)), trimGreenMat);
    sideFrame.position.set(-hutW * 0.5 - 0.02, 1.52, 0); // outer -0.08 m
    const sideGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(1.06, 0.86)), archedWinMat);
    sideGlass.rotation.y = -Math.PI / 2;
    sideGlass.position.set(-hutW * 0.5 - 0.13, 1.52, 0); // -0.05 m proud of frame

    // Summit-facing door & grounded entry step (-z local faces south summit road)
    const doorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 2.15, 0.12)), trimGreenMat);
    doorFrame.position.set(0, 1.08, -hutD * 0.5 - 0.02); // outer -0.08 m
    const hutDoor = new THREE.Mesh(track(new THREE.BoxGeometry(0.96, 1.98, 0.1)), doorRedMat);
    hutDoor.position.set(0, 1.01, -hutD * 0.5 - 0.125); // outer -0.175 m (9.5 cm proud of frame)
    const cosH = Math.cos(hutYaw);
    const sinH = Math.sin(hutYaw);
    const stepZLocal = -hutD * 0.5 - 0.45;
    const stepWX = 42 + stepZLocal * sinH;
    const stepWZ = 174 + stepZLocal * cosH;
    const stepPl = sampleFootprintGround(stepWX, stepWZ, 1.5, 0.85, hutYaw, 0.35);
    const stepTop = 0.08;
    const stepBot = stepPl.minGroundY - 0.35 - hutPl.floorY;
    const stepH = Math.max(0.45, stepTop - stepBot);
    const hutStep = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, stepH, 0.85)), rusticatedMat);
    hutStep.position.set(0, stepBot + stepH * 0.5, stepZLocal);
    hutStep.receiveShadow = true;
    hutStep.userData.surfaceLabel = 'steps';
    walkableMeshes.push(hutStep);

    hutGroup.add(
      hutPlinth,
      hutBody,
      hutRoof,
      stovepipe,
      stoveCap,
      lookoutFrame,
      lookoutGlass,
      lookoutSill,
      sideFrame,
      sideGlass,
      doorFrame,
      hutDoor,
      hutStep
    );
    group.add(hutGroup);
    worldFootprintEntries.push({
      id: 'wanbrow-signal-hut',
      title: 'Cape Wanbrow Signal Hut',
      kind: 'building',
      x: 42,
      z: 174,
      width: hutW,
      depth: hutD,
      yaw: hutYaw,
      group: hutGroup,
    });

    // 2. Separate Timber Flag Shed at (34.5, 173.5) with its own grounded plinth (never floats off ridge!)
    const shedW = 3.2;
    const shedD = 2.5;
    const shedH = 2.15;
    const shedYaw = hutYaw + 0.06;
    const shedPl = sampleFootprintGround(34.5, 173.5, shedW + 0.25, shedD + 0.25, shedYaw, 0.6);
    const shedGroup = new THREE.Group();
    shedGroup.position.set(34.5, shedPl.floorY, 173.5);
    shedGroup.rotation.y = shedYaw;

    const shedFoundBot = shedPl.minGroundY - shedPl.margin - shedPl.floorY;
    const shedFoundH = Math.max(0.65, 0.14 - shedFoundBot);
    const shedPlinth = new THREE.Mesh(
      track(new THREE.BoxGeometry(shedW + 0.26, shedFoundH, shedD + 0.26)),
      rusticatedMat
    );
    shedPlinth.position.y = shedFoundBot + shedFoundH * 0.5;
    shedPlinth.receiveShadow = true;
    shedPlinth.castShadow = true;

    const shedBody = new THREE.Mesh(track(new THREE.BoxGeometry(shedW, shedH, shedD)), wbWallMat);
    shedBody.position.y = shedH * 0.5;
    shedBody.castShadow = true;
    shedBody.receiveShadow = true;

    const shedRoof = buildGableRoof(shedW, shedD, 0.95, 0.25, flagShedRoofMat);
    shedRoof.position.y = shedH - 0.02;

    const shedDoorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 1.82, 0.12)), trimGreenMat);
    shedDoorFrame.position.set(0, 0.92, -shedD * 0.5 - 0.02); // outer -0.08 m
    const shedDoor = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 1.68, 0.1)), doorRedMat);
    shedDoor.position.set(0, 0.86, -shedD * 0.5 - 0.125); // outer -0.175 m (9.5 cm proud of frame)

    shedGroup.add(shedPlinth, shedBody, shedRoof, shedDoorFrame, shedDoor);
    group.add(shedGroup);
    worldFootprintEntries.push({
      id: 'wanbrow-flag-shed',
      title: 'Cape Wanbrow Flag Shed',
      kind: 'building',
      x: 34.5,
      z: 173.5,
      width: shedW,
      depth: shedD,
      yaw: shedYaw,
      group: shedGroup,
    });

    // 3. Tall Timber Flagstaff with Yardarm, Stays & Maritime Signal Flags at (48.5, 173.2)
    const staffPl = sampleFootprintGround(48.5, 173.2, 1.5, 1.5, 0, 0.6);
    const staffGroup = new THREE.Group();
    staffGroup.position.set(48.5, staffPl.floorY, 173.2);

    const staffBot = staffPl.minGroundY - staffPl.margin - staffPl.floorY;
    const staffPlinthH = Math.max(0.7, 0.42 - staffBot);
    const staffPlinth = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.5, staffPlinthH, 1.5)),
      rusticatedMat
    );
    staffPlinth.position.y = staffBot + staffPlinthH * 0.5;
    staffPlinth.receiveShadow = true;
    staffPlinth.castShadow = true;

    const mastLower = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.17, 7.6, 10)), sparMat);
    mastLower.position.y = 4.1;
    mastLower.castShadow = true;
    const mastTop = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.11, 4.4, 8)), sparMat);
    mastTop.position.y = 9.8;
    mastTop.castShadow = true;
    const mastCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 8, 8)), brassHardwareMat);
    mastCap.position.y = 12.05;

    const crosstree = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.12, 0.18)), trimGreenMat);
    crosstree.position.y = 7.75;
    const yardarm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 4.6, 8)), sparMat);
    yardarm.rotation.z = Math.PI / 2 - 0.05;
    yardarm.position.set(0, 8.65, 0.14);
    yardarm.castShadow = true;

    // Angled base timber braces anchoring mast to stone collar
    [-0.45, 0.45].forEach((bx) => {
      const brace = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 1.45, 0.11)), trimGreenMat);
      brace.position.set(bx, 0.92, 0);
      brace.rotation.z = bx > 0 ? 0.36 : -0.36;
      staffGroup.add(brace);
    });

    // Maritime Code Signal Flags & Masthead Harbour Pennant
    const flagSpecs: { x: number; y: number; w: number; h: number; color: number }[] = [
      { x: 0.62, y: 11.45, w: 1.25, h: 0.55, color: 0xb42724 },
      { x: -1.75, y: 8.15, w: 0.85, h: 0.58, color: 0xd9a82c },
      { x: -1.75, y: 7.42, w: 0.85, h: 0.58, color: 0x1b467a },
      { x: 1.75, y: 8.05, w: 0.85, h: 0.58, color: 0xf0eadb },
    ];
    flagSpecs.forEach((fl) => {
      const halyard = new THREE.Mesh(track(new THREE.CylinderGeometry(0.012, 0.012, 8.2, 4)), wroughtIronMat);
      halyard.position.set(fl.x > 0 && fl.y < 10 ? 1.95 : fl.x < 0 ? -1.95 : 0.16, 4.6, 0.14);
      const flagCloth = new THREE.Mesh(
        track(new THREE.BoxGeometry(fl.w, fl.h, 0.035)),
        track(new THREE.MeshStandardMaterial({ color: fl.color, roughness: 0.85 }))
      );
      flagCloth.position.set(fl.x, fl.y, 0.14);
      flagCloth.rotation.y = 0.14;
      flagCloth.castShadow = true;
      staffGroup.add(halyard, flagCloth);
    });

    staffGroup.add(staffPlinth, mastLower, mastTop, mastCap, crosstree, yardarm);
    group.add(staffGroup);
    worldFootprintEntries.push({
      id: 'wanbrow-flagstaff',
      title: 'Cape Wanbrow Signal Flagstaff',
      kind: 'structure',
      x: 48.5,
      z: 173.2,
      width: 1.4,
      depth: 1.4,
      yaw: 0,
      group: staffGroup,
    });

    // Painted Harbour Board notice sign facing the summit road
    const signPl = sampleFootprintGround(42, 179.2, 2.2, 0.4, 0, 0.4);
    const noticeGrp = new THREE.Group();
    noticeGrp.position.set(42, signPl.floorY, 179.2);
    const signBot = signPl.minGroundY - 0.4 - signPl.floorY;
    const postLen = 1.65 - signBot;
    [-0.85, 0.85].forEach((px) => {
      const p = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, postLen, 0.11)), trimGreenMat);
      p.position.set(px, signBot + postLen * 0.5, 0);
      p.castShadow = true;
      noticeGrp.add(p);
    });
    const stSignTex = textures.createSignTexture(
      'SIGNAL STATION',
      'Oamaru Harbour Board',
      '#1e2e24',
      '#f2e8d0',
      'painted'
    );
    const stSignMat = track(new THREE.MeshStandardMaterial({ map: stSignTex, roughness: 0.65 }));
    const stSignBoard = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.72, 0.08)), stSignMat);
    stSignBoard.position.set(0, 1.45, 0);
    stSignBoard.castShadow = true;
    noticeGrp.add(stSignBoard);
    group.add(noticeGrp);
  }

  // U-053 / H-017: no railway bridge over Thames/Severn Streets in 1914 Oamaru. Lower Thames Street
  // crossed the railway on the level (H-014): src/sim/railway.ts.

  tagKind(group, 'street furniture');

  // ---------------------------------------------------------------------------
  // 5. 1914 Gas Street Lanterns, Trees & Seasonal Snow/Wetness Materials (H-003, H-009)
  // ---------------------------------------------------------------------------
  const lampBaseGeo = track(new THREE.CylinderGeometry(0.14, 0.23, 0.86, 8));
  const lampPostGeo = track(new THREE.CylinderGeometry(0.055, 0.11, 4.25, 8));
  const lampLadderBarGeo = track(new THREE.BoxGeometry(0.48, 0.045, 0.045));
  const lampHeadGeo = track(new THREE.CylinderGeometry(0.21, 0.13, 0.44, 6));
  const lampCowlGeo = track(new THREE.ConeGeometry(0.26, 0.20, 6));
  const lampFinialGeo = track(new THREE.CylinderGeometry(0.032, 0.055, 0.11, 6));
  const lampGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffdf9e,
      emissive: new THREE.Color(0xffae42),
      emissiveIntensity: 0.42,
      roughness: 0.24,
    })
  );

  const lampCoords: [number, number][] = [];
  for (let lx = -90; lx <= 85; lx += 30) {
    lampCoords.push([lx, -8.8], [lx, 8.8]);
  }
  for (let lz = -135; lz <= 105; lz += 32) {
    lampCoords.push([-112.5, lz], [-143.5, lz], [87.5, lz]);
  }
  for (let lx = -135; lx <= 75; lx += 35) {
    lampCoords.push([lx, 109.5]);
    lampCoords.push([lx, 187.5]);
  }

  const baseInst = new THREE.InstancedMesh(lampBaseGeo, wroughtIronMat, lampCoords.length);
  const postInst = new THREE.InstancedMesh(lampPostGeo, wroughtIronMat, lampCoords.length);
  const ladderBarInst = new THREE.InstancedMesh(lampLadderBarGeo, wroughtIronMat, lampCoords.length);
  const headInst = new THREE.InstancedMesh(lampHeadGeo, lampGlowMat, lampCoords.length);
  const cowlInst = new THREE.InstancedMesh(lampCowlGeo, wroughtIronMat, lampCoords.length);
  const finialInst = new THREE.InstancedMesh(lampFinialGeo, wroughtIronMat, lampCoords.length);

  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 256;
  haloCanvas.height = 256;
  const haloCtx = haloCanvas.getContext('2d')!;
  const haloGrad = haloCtx.createRadialGradient(128, 128, 0, 128, 128, 126);
  haloGrad.addColorStop(0, 'rgba(255, 240, 198, 0.92)');
  haloGrad.addColorStop(0.08, 'rgba(255, 200, 118, 0.66)');
  haloGrad.addColorStop(0.22, 'rgba(255, 152, 54, 0.28)');
  haloGrad.addColorStop(0.45, 'rgba(255, 118, 28, 0.08)');
  haloGrad.addColorStop(1, 'rgba(255, 100, 20, 0)');
  haloCtx.fillStyle = haloGrad;
  haloCtx.fillRect(0, 0, 256, 256);
  const mantle = haloCtx.createRadialGradient(128, 128, 2, 128, 128, 16);
  mantle.addColorStop(0, 'rgba(255, 248, 224, 0.88)');
  mantle.addColorStop(1, 'rgba(255, 204, 130, 0)');
  haloCtx.fillStyle = mantle;
  haloCtx.fillRect(0, 0, 256, 256);
  const haloTex = track(new THREE.CanvasTexture(haloCanvas));
  haloTex.colorSpace = THREE.SRGBColorSpace;
  const haloMat = track(
    new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
    })
  );
  const lampHalos: THREE.Sprite[] = [];
  lampCoords.forEach(([lx, lz], i) => {
    const lampPl = sampleFootprintGround(lx, lz, 0.44, 0.44, 0, 0.25);
    const ly = lampPl.minGroundY;
    const towardStreet = Math.abs(lz) > 2 && Math.abs(lz) < 20 ? (lz > 0 ? -Math.PI / 2 : Math.PI / 2) : lx > 0 ? Math.PI : 0;
    dummy.rotation.set(0, towardStreet, 0);
    dummy.scale.set(1, 1, 1);

    dummy.position.set(lx, ly + 0.09, lz);
    dummy.updateMatrix();
    baseInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 2.35, lz);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 4.30, lz);
    dummy.updateMatrix();
    ladderBarInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 4.70, lz);
    dummy.updateMatrix();
    headInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 5.01, lz);
    dummy.updateMatrix();
    cowlInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 5.14, lz);
    dummy.updateMatrix();
    finialInst.setMatrixAt(i, dummy.matrix);

    const halo = new THREE.Sprite(haloMat);
    halo.position.set(lx, ly + 4.72, lz);
    halo.scale.set(3.2, 3.2, 1);
    halo.visible = false;
    group.add(halo);
    lampHalos.push(halo);
  });
  // C-065: the two corner lamps of the memorial that burn go with the street's.
  const memorialGlowMat = track(
    new THREE.MeshStandardMaterial({ color: MEMORIAL_GLASS, emissive: lampGlowMat.emissive, emissiveIntensity: 0, roughness: 0.82 })
  );
  memorial.add(buildMemorialLitGlass(track, memorialGlowMat));
  for (const [sx, sz] of MEMORIAL_LAMPS.lit) {
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(
      TROOPERS_MEMORIAL.x + sx * MEMORIAL_LAMPS.at * MEMORIAL_SCALE,
      memorialPl.floorY + MEMORIAL_LAMPS.flameM * MEMORIAL_SCALE,
      TROOPERS_MEMORIAL.z + sz * MEMORIAL_LAMPS.at * MEMORIAL_SCALE
    );
    halo.scale.set(2.4, 2.4, 1);
    halo.visible = false;
    group.add(halo);
    lampHalos.push(halo);
  }
  postInst.castShadow = true;
  baseInst.computeBoundingSphere();
  postInst.computeBoundingSphere();
  ladderBarInst.computeBoundingSphere();
  headInst.computeBoundingSphere();
  cowlInst.computeBoundingSphere();
  finialInst.computeBoundingSphere();
  group.add(baseInst, postInst, ladderBarInst, headInst, cowlInst, finialInst);

  const streetPointLights: THREE.PointLight[] = [];
  const lightPositions: [number, number][] = [
    [-46, 8.8],
    [-12, -8.8],
    [22, 8.8],
    [56, -8.8],
    [95, 45],
    [20, 118],
    [-104, -30],
    [-152, 35],
    [42, 196],
    [-104, -129.5], // the light of the memorial's two lamps, in front of the lion
  ];
  lightPositions.forEach(([px, pz]) => {
    const py = getRenderedGroundHeight(px, pz);
    const pl = new THREE.PointLight(0xffb95e, 0, 28, 1.7);
    pl.position.set(px, py + 4.8, pz);
    group.add(pl);
    streetPointLights.push(pl);
  });

  tagKind(group, 'street lamps');

  // Otago Cabbage Trees & Norfolk Pines along verges & hillsides
  const treeCoords: [number, number][] = [
    [-190, -45], [-192, -10], [-190, 30], [-192, 72], [-174, 110],
    [76, 134], [42, 136], [-12, 138], [-65, 136], [-125, 136],
    // C-026: four of these stood on or over the railway (z -104) and moved a few metres north.
    [112, 108], [115, 78], [58, -110], [18, -114], [-55, -110],
    [-48, -118], [78, -116], [-172, -84], [-172, 145], [108, 135],
  ];
  // C-026: macrocarpa shelter belts past the boundary fence, where the main line leaves the map at both ends.
  // They are what a train goes behind. Our placement: no source for shelter belts at these spots (MOOD.md 3, U).
  const shelterBelt: [number, number][] = [
    ...[-98, -90, -82, -74, -66, -58, -50, -42, -34, -26, -18].map((z): [number, number] => [-196.5, z]),
    ...[86, 78, 70, 62, 54, 46, 38, 30, 22].map((x): [number, number] => [x, -184]),
  ];
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x4e3e2d, roughness: 0.92 }));
  const cardMat = (map: THREE.Texture) =>
    track(
      new THREE.MeshStandardMaterial({
        map,
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0,
        transparent: true,
        alphaTest: 0.28,
        side: THREE.DoubleSide,
      })
    );
  const cabbageMat = cardMat(textures.cabbageTree);
  const macrocarpaMat = cardMat(textures.macrocarpa);

  // One plane, yawed toward the camera. A second crossed plane shows up as a
  // knife edge through a wide crown. Local +z faces the viewer when
  // rotation.y = atan2(camera.x - x, camera.z - z).
  const uprightCard = (width: number, height: number) => {
    const g = track(new THREE.PlaneGeometry(width, height));
    g.translate(0, height * 0.5, 0);
    return g;
  };
  const foliageBillboards: { mesh: THREE.InstancedMesh; places: { x: number; y: number; z: number; s: number }[] }[] = [];
  const cabbageGeo = uprightCard(3.6, 7.2);
  const macroGeo = uprightCard(10.4, 5.2);
  const cabbageCoords = treeCoords.filter((_, i) => i % 2 === 0);
  const macroCoords = [...treeCoords.filter((_, i) => i % 2 === 1), ...shelterBelt];
  const cabbageInst = new THREE.InstancedMesh(cabbageGeo, cabbageMat, cabbageCoords.length);
  const macroInst = new THREE.InstancedMesh(macroGeo, macrocarpaMat, macroCoords.length);
  cabbageInst.name = 'cabbage-cards';
  macroInst.name = 'macrocarpa-cards';
  const tint = new THREE.Color();
  const placeCards = (coords: [number, number][], inst: THREE.InstancedMesh) => {
    const places: { x: number; y: number; z: number; s: number }[] = [];
    coords.forEach(([tx, tz], i) => {
      const ty = getRenderedGroundHeight(tx, tz);
      const sc = 0.85 + ((i * 37) % 10) * 0.04;
      places.push({ x: tx, y: ty, z: tz, s: sc });
      dummy.position.set(tx, ty, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      tint.setRGB(0.92 + (i % 3) * 0.03, 0.94, 0.9);
      inst.setColorAt(i, tint);
    });
    inst.castShadow = false;
    inst.frustumCulled = false;
    inst.computeBoundingSphere();
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    foliageBillboards.push({ mesh: inst, places });
    group.add(inst);
  };
  placeCards(cabbageCoords, cabbageInst);
  placeCards(macroCoords, macroInst);

  // Signature White-Painted Slatted Street Tree Guards & Saplings (from photo 1: Oamaru.N.Z.F.G.R.5747)
  const treeGuardCoords = TREE_GUARD_COORDS;
  const whitePaintMat = track(new THREE.MeshStandardMaterial({ color: 0xede6d8, roughness: 0.78 }));
  const saplingCardMat = cardMat(textures.cabbageTree);
  const guardPostGeo = track(new THREE.BoxGeometry(0.06, 1.85, 0.06));
  const guardRingGeo = track(new THREE.BoxGeometry(0.74, 0.07, 0.74));
  const saplingTrunkGeo = track(new THREE.CylinderGeometry(0.055, 0.085, 2.75, 6));
  const saplingCrownGeo = uprightCard(1.45, 2.9);
  const saplingPlaces: { x: number; y: number; z: number; s: number }[] = [];

  const tgCount = treeGuardCoords.length;
  const guardPostsInst = new THREE.InstancedMesh(guardPostGeo, whitePaintMat, tgCount * 4);
  const guardTopInst = new THREE.InstancedMesh(guardRingGeo, whitePaintMat, tgCount);
  const saplingTrunkInst = new THREE.InstancedMesh(saplingTrunkGeo, trunkMat, tgCount);
  const saplingCrownInst = new THREE.InstancedMesh(saplingCrownGeo, saplingCardMat, tgCount);
  saplingCrownInst.name = 'sapling-cards';

  treeGuardCoords.forEach(([tx, tz], i) => {
    const guardPl = sampleFootprintGround(tx, tz, 0.7, 0.7, 0, 0.2);
    const ty = guardPl.minGroundY;
    const offsets: [number, number][] = [[-0.31, -0.31], [0.31, -0.31], [-0.31, 0.31], [0.31, 0.31]];
    offsets.forEach(([ox, oz], oi) => {
      dummy.position.set(tx + ox, ty + 0.70, tz + oz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      guardPostsInst.setMatrixAt(i * 4 + oi, dummy.matrix);
    });
    dummy.position.set(tx, ty + 1.52, tz);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    guardTopInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, ty + 1.48, tz);
    dummy.updateMatrix();
    saplingTrunkInst.setMatrixAt(i, dummy.matrix);

    const sc = 0.85 + (i % 4) * 0.12;
    saplingPlaces.push({ x: tx, y: ty + 1.7, z: tz, s: sc });
    dummy.position.set(tx, ty + 1.7, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    saplingCrownInst.setMatrixAt(i, dummy.matrix);
  });
  guardPostsInst.castShadow = true;
  saplingCrownInst.castShadow = false;
  saplingCrownInst.frustumCulled = false;
  foliageBillboards.push({ mesh: saplingCrownInst, places: saplingPlaces });
  guardPostsInst.computeBoundingSphere();
  guardTopInst.computeBoundingSphere();
  saplingTrunkInst.computeBoundingSphere();
  saplingCrownInst.computeBoundingSphere();
  group.add(guardPostsInst, guardTopInst, saplingTrunkInst, saplingCrownInst);

  tagKind(group, 'trees');

  // 1914 Timber Telegraph & Telephone Poles with Crossarms & Glass Insulators (H-003: no electric power lines)
  const poleSpecs = TELEGRAPH_POLE_SPECS;
  const telePoleGeo = track(new THREE.CylinderGeometry(0.11, 0.16, 8.2, 7));
  const teleArmGeo = track(new THREE.BoxGeometry(1.75, 0.11, 0.11));
  const teleInsulatorGeo = track(new THREE.CylinderGeometry(0.032, 0.044, 0.095, 6, 1, true));
  const teleInsulatorMat = track(new THREE.MeshStandardMaterial({ color: 0x7cb8b0, roughness: 0.22, metalness: 0.06 }));
  const telePoleInst = new THREE.InstancedMesh(telePoleGeo, trunkMat, poleSpecs.length);
  const teleArmInst = new THREE.InstancedMesh(teleArmGeo, whitePaintMat, poleSpecs.length * 2);
  const insulatorOffsets = [-0.72, -0.34, 0.34, 0.72];
  const teleInsulatorInst = new THREE.InstancedMesh(
    teleInsulatorGeo,
    teleInsulatorMat,
    poleSpecs.length * 2 * insulatorOffsets.length
  );
  let insIdx = 0;
  poleSpecs.forEach(([px, pz, rotY], i) => {
    const polePl = sampleFootprintGround(px, pz, 0.34, 0.34, rotY, 0.3);
    const py = polePl.minGroundY;
    dummy.position.set(px, py + 3.7, pz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    telePoleInst.setMatrixAt(i, dummy.matrix);

    [7.25, 6.65].forEach((armY, armIdx) => {
      dummy.position.set(px, py + armY, pz);
      dummy.rotation.set(0, rotY, 0);
      dummy.updateMatrix();
      teleArmInst.setMatrixAt(i * 2 + armIdx, dummy.matrix);

      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      insulatorOffsets.forEach((ox) => {
        dummy.position.set(px + cosR * ox, py + armY + 0.095, pz - sinR * ox);
        dummy.rotation.set(0, rotY, 0);
        dummy.updateMatrix();
        teleInsulatorInst.setMatrixAt(insIdx++, dummy.matrix);
      });
    });
  });
  telePoleInst.castShadow = true;
  telePoleInst.computeBoundingSphere();
  teleArmInst.computeBoundingSphere();
  teleInsulatorInst.computeBoundingSphere();
  group.add(telePoleInst, teleArmInst, teleInsulatorInst);

  // U-056: farm boundary fence along the land edges of the world (the car's WORLD_EDGE stop, physics.ts).
  group.add(buildBoundaryFence(track));

  // Telegraph wires (13 Dec playtest: poles stood with bare insulators). One wire per insulator, strung to
  // the matching insulator of the next pole in the same line (same rotY and same x or z), with a slight sag.
  {
    const insTop = 0.095 + 0.05;
    const runs = new Map<string, [number, number, number, number][]>();
    poleSpecs.forEach(([px, pz, rotY]) => {
      const alongZ = Math.abs(Math.sin(rotY)) < 0.5;
      const key = alongZ ? `z:${px.toFixed(1)}` : `x:${pz.toFixed(1)}`;
      const py = sampleFootprintGround(px, pz, 0.34, 0.34, rotY, 0.3).minGroundY;
      if (!runs.has(key)) runs.set(key, []);
      runs.get(key)!.push([px, pz, rotY, py]);
    });
    const WIRE_SEGS = 12;
    const wirePts: number[] = [];
    runs.forEach((list, key) => {
      const alongZ = key.startsWith('z:');
      list.sort((a, b) => (alongZ ? a[1] - b[1] : a[0] - b[0]));
      for (let i = 0; i + 1 < list.length; i++) {
        const [ax, az, aRot, ay] = list[i];
        const [bx2, bz2, , by] = list[i + 1];
        const span = Math.hypot(bx2 - ax, bz2 - az);
        if (span > 60) continue;
        const sag = Math.min(0.9, span * 0.022);
        const cosR = Math.cos(aRot);
        const sinR = Math.sin(aRot);
        [7.25, 6.65].forEach((armY) => {
          insulatorOffsets.forEach((ox) => {
            const sx0 = ax + cosR * ox;
            const sz0 = az - sinR * ox;
            const sy0 = ay + armY + insTop;
            const ex0 = bx2 + cosR * ox;
            const ez0 = bz2 - sinR * ox;
            const ey0 = by + armY + insTop;
            for (let k = 0; k < WIRE_SEGS; k++) {
              for (const t of [k / WIRE_SEGS, (k + 1) / WIRE_SEGS]) {
                wirePts.push(
                  sx0 + (ex0 - sx0) * t,
                  sy0 + (ey0 - sy0) * t - sag * 4 * t * (1 - t),
                  sz0 + (ez0 - sz0) * t
                );
              }
            }
          });
        });
      }
    });
    const wireGeo = track(new THREE.BufferGeometry());
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
    const wireMat = track(new THREE.LineBasicMaterial({ color: 0x2b2a28, transparent: true, opacity: 0.85 }));
    const wires = new THREE.LineSegments(wireGeo, wireMat);
    wires.name = 'telegraph-wires';
    group.add(wires);
  }

  tagKind(group, 'poles, wires and fences');

  // C-157: the land beyond the boundary fence: far paddocks, country roads, paddock fences, gorse, the last houses.
  const countryside = buildCountryside(track, terrainMat);
  group.add(countryside.group);
  tagKind(group, 'countryside');

  // Natural Crossed-Blade Otago Tussock Grass Clumps (open paddocks, Cape Wanbrow & verges; seeded 2-5 clump groups, >= 0.55 m from any built surface)
  let tuftSeed = 0x1914033;
  const nextTuftRand = () => {
    tuftSeed = (tuftSeed * 1664525 + 1013904223) >>> 0;
    return tuftSeed / 0xffffffff;
  };
  const TUSSOCK_EDGE_CLEARANCE_M = 0.55;
  const tuftCoords: [number, number][] = [];
  let tussockGroupCount = 0;

  const scatterTussockRegion = (
    xMin: number,
    xMax: number,
    zMin: number,
    zMax: number,
    clusterCount: number
  ) => {
    for (let c = 0; c < clusterCount; c++) {
      const cx = xMin + nextTuftRand() * (xMax - xMin);
      const cz = zMin + nextTuftRand() * (zMax - zMin);
      const targetSize = 2 + Math.floor(nextTuftRand() * 4); // 2..5 clumps per natural group
      const groupClumps: [number, number][] = [];
      for (let attempt = 0; attempt < targetSize * 3 && groupClumps.length < targetSize; attempt++) {
        const ang = nextTuftRand() * Math.PI * 2;
        const rad = attempt === 0 ? nextTuftRand() * 0.3 : 0.38 + nextTuftRand() * 1.15;
        const px = Number((cx + Math.cos(ang) * rad).toFixed(2));
        const pz = Number((cz + Math.sin(ang) * rad).toFixed(2));
        if (
          checkTussockPlacement(px, pz, TUSSOCK_EDGE_CLEARANCE_M).valid &&
          groupClumps.every(([ex, ez]) => Math.hypot(ex - px, ez - pz) >= 0.28)
        ) {
          groupClumps.push([px, pz]);
        }
      }
      if (groupClumps.length >= 2) {
        tussockGroupCount++;
        for (let k = 0; k < groupClumps.length; k++) {
          tuftCoords.push(groupClumps[k]);
        }
      }
    }
  };

  // Cape Wanbrow headland hillsides, terraces & summit ridge paddocks
  scatterTussockRegion(-138, 82, 130, 182, 26);
  scatterTussockRegion(-152, 86, 206, 232, 18);
  scatterTussockRegion(-12, 78, 72, 106, 12);
  // Northern paddocks (north of Civic Loop & around railway corridor east)
  scatterTussockRegion(-170, 82, -208, -162, 18);
  scatterTussockRegion(-46, 80, -142, -80, 16);
  // Western Severn Street hills & outer paddocks
  scatterTussockRegion(-216, -166, -148, 198, 22);

  // Build a multi-blade fanned tussock grass clump (5 slender curved blades — no pyramids!)
  const bladePositions: number[] = [];
  const bladeNormals: number[] = [];
  const bladeIndices: number[] = [];
  const bladeCount = 5;
  for (let b = 0; b < bladeCount; b++) {
    const ang = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.28;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const px = -sa;
    const pz = ca;
    const h = 0.28 + (b % 3) * 0.07;
    const lean = 0.14 + (b % 2) * 0.06;
    const halfW = 0.032;
    const baseIdx = b * 4;
    // Base left, base right, mid flare, tip
    bladePositions.push(
      px * halfW, 0, pz * halfW,
      -px * halfW, 0, -pz * halfW,
      ca * lean * 0.45 + px * (halfW * 0.55), h * 0.55, sa * lean * 0.45 + pz * (halfW * 0.55),
      ca * lean, h, sa * lean
    );
    for (let k = 0; k < 4; k++) bladeNormals.push(0, 1, 0);
    bladeIndices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx + 1, baseIdx + 3, baseIdx + 2);
  }
  const tuftGeo = track(new THREE.BufferGeometry());
  tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladePositions, 3));
  tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(bladeNormals, 3));
  tuftGeo.setIndex(bladeIndices);
  tuftGeo.computeVertexNormals();
  const tuftMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6b6f3d,
      roughness: 0.95,
      side: THREE.DoubleSide,
    })
  );
  if (tuftCoords.length > 0) {
    const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCoords.length);
    // C-157: a clump on a country road or under a house beyond the fence is not drawn. Its turn and size are
    // still drawn from the seed, so every other clump on the map is exactly as it was.
    let tuftsDrawn = 0;
    tuftCoords.forEach(([tx, tz], i) => {
      const ty = getRenderedGroundHeight(tx, tz);
      dummy.position.set(tx, ty - 0.01, tz);
      dummy.rotation.set(0, i * 1.17 + nextTuftRand() * 0.4, 0);
      const sx = 0.84 + nextTuftRand() * 0.36;
      const sy = 0.78 + nextTuftRand() * 0.42;
      const sz = 0.84 + nextTuftRand() * 0.36;
      if (isCountrysideBuilt(tx, tz)) return;
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      tuftInst.setMatrixAt(tuftsDrawn++, dummy.matrix);
    });
    tuftInst.count = tuftsDrawn;
    tuftInst.computeBoundingSphere();
    group.add(tuftInst);
  }

  tagKind(group, 'grass');
  tileInstances(group); // C-139: last, so every fence, lamp, pole and grass set above is cut into tiles.

  const cNormalTerrain = new THREE.Color(0xffffff);
  const cSnowTerrain = new THREE.Color(0xeef3f8);
  const cNormalRoad = new THREE.Color(0xffffff);
  const cSnowRoad = new THREE.Color(0xe6edf4);
  const cNormalRoof = new THREE.Color(0xffffff);
  const cSnowRoof = new THREE.Color(0xe9eff5);

  let lastElapsedSec = 0;

  return {
    group,
    update: (elapsedTime: number, timeHour = 12, view?: THREE.Vector3) => {
      lastElapsedSec = elapsedTime;
      if (view) {
        for (let b = 0; b < foliageBillboards.length; b++) {
          const batch = foliageBillboards[b];
          for (let i = 0; i < batch.places.length; i++) {
            const p = batch.places[i];
            dummy.position.set(p.x, p.y, p.z);
            dummy.rotation.set(0, Math.atan2(view.x - p.x, view.z - p.z), 0);
            dummy.scale.set(p.s, p.s, p.s);
            dummy.updateMatrix();
            batch.mesh.setMatrixAt(i, dummy.matrix);
          }
          batch.mesh.instanceMatrix.needsUpdate = true;
        }
      }
      harbour.setTime(elapsedTime);
      shipGroup.position.y = -1.08 + Math.sin(elapsedTime * 1.1) * 0.07;
      shipGroup.rotation.z = Math.sin(elapsedTime * 0.85) * 0.012;
      shipGroup.rotation.x = Math.cos(elapsedTime * 0.65) * 0.008;
      updateMooringLines();

      for (let i = 0; i < shipSmokePuffs.length; i++) {
        const phase = (elapsedTime * 0.24 + i / shipSmokePuffs.length) % 1;
        const puff = shipSmokePuffs[i];
        const fadeIn = Math.min(1, phase / 0.14);
        const fadeOut = Math.pow(1 - phase, 1.4);
        puff.material.opacity = fadeIn * fadeOut * 0.52;
        puff.material.rotation = elapsedTime * (i % 2 === 0 ? 0.14 : -0.11) + i * 0.9;
        puff.position.set(
          -4.08 - phase * 7.8,
          11.05 + phase * 8.4,
          -phase * 1.6 + Math.sin(elapsedTime * 0.85 + i * 1.15) * (0.35 + phase * 1.35)
        );
        const sc = 1.45 + phase * 4.4;
        puff.scale.set(sc * 1.15, sc, 1);
      }

      // Rotate Chief Post Office clock hands cleanly to current Oamaru hour
      const hourAngle = -((timeHour % 12) / 12) * Math.PI * 2;
      const minAngle = -((timeHour % 1) * Math.PI * 2);
      for (let i = 0; i < clockHands.length; i++) {
        clockHands[i].hour.rotation.z = hourAngle;
        clockHands[i].minute.rotation.z = minAngle;
      }

      // U-059: the shunter works the harbour line at walking pace, easing to a stop at each end
      // (yard to the Sumpter Wharf buffer; in a Race it keeps to the yard, off the circuit).
      const prevTrainS = currentTrainS;
      lastElapsed = elapsedTime;
      currentTrainS = shunterArcLength(elapsedTime + trainClockOffset, trainRace);
      const trainVel = currentTrainS - prevTrainS;
      trainSpeed = Math.abs(trainVel) < 2 ? trainVel : 0;
      placeTrain();
      for (let i = 0; i < steamPuffs.length; i++) {
        // Two engines, seven puffs each.
        const phase = (elapsedTime * 0.85 + ((i >> 1) * 2) / steamPuffs.length) % 1;
        const puff = steamPuffs[i];
        puff.position.set(
          Math.sin(elapsedTime * 2.1 + i) * 0.25 * phase,
          3.55 + phase * 3.1,
          2.5 - phase * 1.4
        );
        const sc = 0.65 + phase * 1.7;
        puff.scale.setScalar(sc);
      }
    },
    getTrainPos: () => ({ x: trainPose.x, z: trainPose.z }),
    setTrainRaceMode: (race: boolean) => {
      trainRace = race;
    },
    placeShunterForQa: (s: number) => {
      trainClockOffset = shunterTimeFor(s, trainRace) - lastElapsed;
      return { s: shunterArcLength(lastElapsed + trainClockOffset, trainRace), race: trainRace };
    },
    getShunterForQa: () => ({
      s: currentTrainS,
      loco: { ...trainPose },
      wagon: { ...trainVehicles[trainVehicles.length - 1].pose },
      wagons: trainVehicles.slice(1).map((v) => ({ ...v.pose })),
      modelsMounted: trainVehicles.filter((v) => v.rig !== null).length,
      race: trainRace,
    }),
    getTrainObstacles: (frameDt: number): TrainObstacle[] => {
      const v = frameDt > 0 ? trainSpeed / frameDt : 0;
      return trainVehicles.map((veh, i) => ({ pose: veh.pose, box: SHUNTER_BOXES[i], v })).map(({ pose, box, v: sp }) => ({
        x: pose.x,
        z: pose.z,
        yaw: Math.atan2(pose.tx, pose.tz),
        box,
        vx: pose.tx * sp,
        vz: pose.tz * sp,
      }));
    },
    getRoadObstructionGroups: () => roadObstructionGroups,
    setMainLineTrain: (vehicles, dir) => {
      mainTrain.forEach((v, i) => {
        const at = vehicles[i];
        v.group.visible = Boolean(at);
        if (!at) return;
        v.group.position.set(at.x, railTopAt(at.x, at.z) + 0.006 - RAIL_FLANGE_DEPTH, at.z);
        v.group.rotation.set(0, at.yaw, 0);
        if (v.rig) poseRailRig(v.rig, (dir * at.s) / v.spec.wheelRadius);
      });
    },
    getFootprintEntries: (): readonly FootprintAuditEntry[] => worldFootprintEntries,
    getChimneys: () => chimneys,
    setAtmosphereVisuals: (
      wetness: number,
      snowCover: number,
      nightFactor: number,
      skyColor: THREE.Color,
      sunDir: THREE.Vector3,
      sunColor: THREE.Color,
      overrides?: { gasStreetLampsLit?: boolean | null; windowLightsLit?: boolean | null }
    ) => {
      harbour.setLight(skyColor, sunColor, sunDir);
      cobbleMat.roughness = 0.82 - wetness * 0.58;
      cobbleMat.metalness = 0.02;
      macadamMat.roughness = 0.92 - wetness * 0.5;
      macadamMat.metalness = 0.02;
      thamesTyneMat.roughness = SURFACE_PALETTE['road.shingle'].roughness - wetness * 0.48;
      thamesTyneMat.metalness = 0.02;
      gutterChannelMat.roughness = SURFACE_PALETTE['road.channel'].roughness - wetness * 0.52;
      gutterChannelMat.metalness = 0.02;
      wharfMat.roughness = 0.84 - wetness * 0.5;
      mudMat.roughness = 0.58 - wetness * 0.4;
      potholePuddleMat.roughness = 0.36 - wetness * 0.22;
      potholePuddleMat.metalness = 0.02;

      // Snow / winter frost accumulation across verges, roofs & road shoulders
      const snowClamped = Math.max(0, Math.min(1, snowCover));
      snowUniform.value = snowClamped;
      countryside.setSnow(snowClamped);
      terrainMat.color.copy(cNormalTerrain).lerp(cSnowTerrain, snowClamped * 0.9);
      footpathMat.color.copy(cNormalRoad).lerp(cSnowRoad, snowClamped * 0.8);
      macadamMat.color.copy(cNormalRoad).lerp(cSnowRoad, snowClamped * 0.8);
      thamesTyneMat.color.copy(cShingleTint).lerp(cSnowRoad, snowClamped * 0.8);
      gutterChannelMat.color.copy(cChannelTint).lerp(cSnowRoad, snowClamped * 0.78);
      cobbleMat.color.copy(cNormalRoad).lerp(cSnowRoad, snowClamped * 0.8);
      ironRoofMat.color.copy(cNormalRoof).lerp(cSnowRoof, snowClamped * 0.85);
      redOxideRoofMat.color.copy(cNormalRedOxideRoof).lerp(cSnowRoof, snowClamped * 0.85);
      tuftMat.color.setHex(0x6b6f3d).lerp(cSnowTerrain, snowClamped * 0.72);
      cabbageMat.color.setHex(0xffffff).lerp(cSnowTerrain, snowClamped * 0.5);
      macrocarpaMat.color.setHex(0xffffff).lerp(cSnowTerrain, snowClamped * 0.5);
      saplingCardMat.color.setHex(0xffffff).lerp(cSnowTerrain, snowClamped * 0.5);
      const tSec = lastElapsedSec;
      const gasFlicker = 0.94 + 0.06 * Math.sin(tSec * 5.7) * Math.cos(tSec * 3.1);
      const gasFactor =
        overrides?.gasStreetLampsLit === true
          ? Math.max(nightFactor, 0.85)
          : overrides?.gasStreetLampsLit === false
            ? 0
            : nightFactor;
      const winFactor =
        overrides?.windowLightsLit === true
          ? Math.max(nightFactor, 0.85)
          : overrides?.windowLightsLit === false
            ? 0
            : nightFactor;
      const haloOn = gasFactor > 0.08;
      haloMat.opacity = haloOn ? (gasFactor - 0.08) * 0.72 * gasFlicker : 0;
      for (let i = 0; i < lampHalos.length; i++) lampHalos[i].visible = haloOn;

      lampGlowMat.emissiveIntensity = (0.32 + gasFactor * 2.1) * gasFlicker;
      memorialGlowMat.emissiveIntensity = gasFactor * 2.42 * gasFlicker; // plain glass by day, like the two that do not burn
      moleBeaconMat.emissiveIntensity = 0.35 + gasFactor * 2.4;

      for (let i = 0; i < cornerLanternGlowMats.length; i++) {
        cornerLanternGlowMats[i].emissiveIntensity = (0.32 + gasFactor * 2.0) * gasFlicker;
      }
      archedWinMat.emissiveIntensity = winFactor * 0.78;
      shopfrontWinMat.emissiveIntensity = winFactor * 0.85;
      openWinMat.emissiveIntensity = 0.08 + winFactor * 0.85;
      operaArchedWinMat.emissiveIntensity = winFactor * 1.05;
      operaShopfrontWinMat.emissiveIntensity = winFactor * 1.15;
      operaOpenWinMat.emissiveIntensity = 0.06 + winFactor * 1.1;
      openDoorInteriorMat.emissiveIntensity = 0.2 + winFactor * 0.92;
      for (let i = 0; i < clockHands.length; i++) {
        clockHands[i].faceMat.emissiveIntensity = 0.1 + gasFactor * 0.75;
      }
      const poolIntensity = gasFactor * 14.0 * gasFlicker;
      for (let i = 0; i < streetPointLights.length; i++) {
        streetPointLights[i].intensity = poolIntensity;
      }
    },
    dispose: () => {
      harbour.dispose();
      disposables.forEach((d) => d.dispose());
    },
    getOverhaulPocInfo: () => ({
      block: OVERHAUL_POC_BLOCK,
      buildings: pocBuildings,
      swappedMeshMaterials: pocSwappedMeshMaterials,
      libraryMaterials: materialLibrary.count(),
    }),
    getWalkableMeshes: () => walkableMeshes,
    getTussockCoords: () => tuftCoords,
    getTussockGroupCount: () => tussockGroupCount,
  };
}
