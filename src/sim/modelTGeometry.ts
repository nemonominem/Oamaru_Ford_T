import * as THREE from 'three';
import { STEERING_MOUNT, STEERING_WHEEL, buildSteeringWheel, columnAxis, wheelCentre } from './steeringWheel';
import { KiwiDriverRig, createCharacterPool } from './characterModels';
import { loadModel, standInFor, type LoadedModel } from './assetModels';
import { LESSON_SEAT, seatPerson } from './carSeats';
import { arthurSteppingOut, playerOnFoot } from './seatSwap';
import type { PersonFigure } from './roster';
import { adoptSkinnedDriver, splitHead } from './driverRig';
import { settleShape } from './seatedShape';
import { attachSkinnedFigure, type SkinnedFigure } from './skinnedFigure';
import { joinStillParts } from './render/joinStill';
import { createRiderTiers, type RiderTiers } from './render/riderTiers';
import { buildTouringFittings, type LampState } from './modelTFittings';
import { FORD } from './vehicles/fordTable';
import { buildFordBody } from './vehicles/fordBody';
import { PANELS, ENAMEL, buildTouringPanels, radiatorShellShape } from './modelTPanels';

export type ModelTInstrumentKey =
  | 'ignition'
  | 'sparkThrottle'
  | 'crank'
  | 'pedals'
  | 'handbrake'
  | 'gauges';

export interface ModelTRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  bodyGroup: THREE.Group;
  /** Frame of the driver's place: its origin stands at `cab` of the vehicle's row (vehicles/vehicleSpecs.ts). */
  cab: THREE.Group;
  /** In the cab: what the driver sits on, raised by the vehicle's `sitUp`. */
  driverSeat: THREE.Group;
  /** The Ford's rim, tyre and spokes on each wheel, inside its spin group. */
  wheelDress: THREE.Group[];
  /** Reflector, beam and light of each head lamp, the right one first; their place is the Ford's lamp. */
  headBeams: [THREE.Group, THREE.Group];
  wheelHubs: [THREE.Group, THREE.Group, THREE.Group, THREE.Group]; // FL, FR, RL, RR
  wheelSpinGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  frontKnuckles: [THREE.Group, THREE.Group]; // FL, FR steering pivots
  frontAxle: THREE.Mesh;
  rearAxle: THREE.Mesh;
  diffMesh: THREE.Mesh;
  steeringWheel: THREE.Group;
  sparkLeverPivot: THREE.Group;
  throttleLeverPivot: THREE.Group;
  handCrank: THREE.Group;
  handbrakeLever: THREE.Group;
  speedometerNeedle: THREE.Group;
  ammeterNeedle: THREE.Group;
  wiperPivot: THREE.Group;
  fenderPaint: THREE.MeshPhysicalMaterial;
  /** The picture of the sky that the enamel shows, as strongly as ENAMEL says. Give it each new `scene.environment`. */
  setSky: (sky: THREE.Texture) => void;
  fenderMud: { value: number };
  driverRig: KiwiDriverRig;
  arthurDriverRig: KiwiDriverRig;
  /** Swap a driver for its skinned Blender model (done automatically when the GLB loads; tests call it). */
  adoptDriverModel: (who: 'player' | 'arthur', model: { scene: THREE.Object3D; animations?: THREE.AnimationClip[] }) => import('./driverRig').SkinnedDriver;
  /** What the people in the car look like from near and from far (render/riderTiers.ts). */
  riders: RiderTiers;
  /** Whose figure the player has: at the wheel, beside Arthur on his tour and walking round the car after it (roster.ts). */
  setPlayer: (figure: PersonFigure) => void;
  pedals: {
    low: THREE.Mesh;
    reverse: THREE.Mesh;
    brake: THREE.Mesh;
  };
  headlights: [THREE.SpotLight, THREE.SpotLight];
  headlightBulbs: [THREE.Mesh, THREE.Mesh];
  headlightCones: [THREE.Mesh, THREE.Mesh];
  coolingFan: THREE.Group;
  setHighlightedInstrument: (key: ModelTInstrumentKey | null, elapsed: number) => void;
  /** C-131 G12: the canvas top is up (rain, snow) or folded behind the rear seat (fine weather). */
  setTopUp: (up: boolean) => void;
  /** C-131 G8: gas head lamps, kerosene side and tail lamps, all lit together. */
  setLamps: (state: LampState) => void;
  /** Bounds of each named fitting (lamps, generator, script, boards) in the chassis frame. */
  fittingBounds: Record<string, THREE.Box3>;
  /** Bounds of the bonnet and each mudguard in the chassis frame (C-154). */
  panelBounds: Record<string, THREE.Box3>;
  /** Bounds of each named part of the body in the chassis frame (vehicles/fordBody.ts). */
  bodyBounds: Record<string, THREE.Box3>;
  setOccupantMode: (mode: 'player-driver' | 'arthur-driver' | 'handover', isFirstPerson: boolean) => void;
  updateOccupants: (
    speedMps: number,
    roll: number,
    steerAngle: number,
    elapsed: number,
    headYaw: number,
    headPitch: number,
    handoverT: number
  ) => void;
  /**
   * C-205: joins the parts that never move against one another into one mesh per material (render/joinStill.ts), for drawing. Call it
   * once, before simplifyShadows(). The parts of getSeatAuditRefs() keep their places and their `visible`, but are drawn no more.
   */
  joinParts: () => void;
  getSeatAuditRefs: () => {
    cabMeshes: {
      leftSide: THREE.Mesh;
      rightSide: THREE.Mesh;
      frontSeatCushion: THREE.Mesh;
      frontSeatBack: THREE.Mesh;
      rearSeatCushion: THREE.Mesh;
      rearSeatBack: THREE.Mesh;
      floorPan: THREE.Mesh;
      /** The hood when it is up. */
      canopyRoof: THREE.Group;
      wsGlass: THREE.Mesh;
    };
    occupants: {
      id: 'driverRig' | 'arthurDriverRig' | 'playerPassengerRig';
      group: THREE.Group;
      bodyAndHeadGroup?: THREE.Group;
      armsGroup?: THREE.Group;
    }[];
  };
  dispose: () => void;
}

export function buildFordModelT(
  isSoftwareGl: boolean,
  radiatorHoneycombTex?: THREE.CanvasTexture
): ModelTRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  root.name = 'model-t';
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);
  /** The Ford's own sheet metal, wood, leather and canvas: what another vehicle's body takes the place of (vehicles/vehicleRig.ts). */
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'model-t-body';
  /** The driver's place: wheel, levers, pedals and whoever sits in front. Every vehicle has this one, put where its row says. */
  const cab = new THREE.Group();
  cab.name = 'cab';
  cab.position.set(...FORD.cab);
  chassisGroup.add(bodyGroup, cab);

  // Materials — 1914 Henry Ford black enamel, polished brass, hickory wood, leather, rubber
  const enamel = () => track(new THREE.MeshPhysicalMaterial({ ...ENAMEL, clearcoat: isSoftwareGl ? 0 : ENAMEL.clearcoat }));
  const blackPaint = enamel();
  /** The same enamel, on the parts that take the mud of the road. */
  const fenderPaint = enamel();
  const fenderMud = { value: 0 };
  const fenderMudColor = new THREE.Color(0x4b3b27);
  fenderPaint.onBeforeCompile = (shader) => {
    shader.uniforms.uMudAmount = fenderMud;
    shader.uniforms.uMudColor = { value: fenderMudColor };
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nvarying float vFenderY;'
    ).replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvFenderY = position.y;'
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFenderY;\nuniform float uMudAmount;\nuniform vec3 uMudColor;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float mudBand = 1.0 - smoothstep(0.42, 0.70, vFenderY);
diffuseColor.rgb = mix(diffuseColor.rgb, uMudColor, clamp(uMudAmount, 0.0, 1.0) * mudBand);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, min(1.0, roughnessFactor + 0.55), clamp(uMudAmount, 0.0, 1.0) * mudBand);`
      );
  };
  fenderPaint.customProgramCacheKey = () => 'fender-mud-band';

  const chassisSteel = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1b1e,
      roughness: 0.58,
      metalness: 0.55,
    })
  );

  const polishedBrass = track(
    new THREE.MeshStandardMaterial({
      color: 0xd9a84e,
      roughness: 0.2,
      metalness: 0.92,
    })
  );

  // Per-instrument highlightable clones so pulsing an instrument never glows the whole chassis
  const instrumentHighlightMats: Record<ModelTInstrumentKey, THREE.MeshStandardMaterial> = {
    ignition: track(polishedBrass.clone()),
    sparkThrottle: track(polishedBrass.clone()),
    crank: track(polishedBrass.clone()),
    pedals: track(chassisSteel.clone()),
    handbrake: track(polishedBrass.clone()),
    gauges: track(polishedBrass.clone()),
  };

  const darkRubber = track(
    new THREE.MeshStandardMaterial({
      color: 0x1d1d1f,
      roughness: 0.88,
      metalness: 0.04,
    })
  );

  const hickoryWood = track(
    new THREE.MeshStandardMaterial({
      color: 0x6f4726,
      roughness: 0.62,
      metalness: 0.05,
    })
  );

  const tuftedLeather = track(
    new THREE.MeshStandardMaterial({
      color: 0x221b18,
      roughness: 0.72,
      metalness: 0.05,
    })
  );

  // Black leathercloth, as on every open Ford of 1914 (H-161).
  const canvasTopMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b1b1c,
      roughness: 0.82,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbe7ee,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    })
  );

  // 1. Frame, dash board, tub, seats, screen, hood and horn (C-207): vehicles/fordBody.ts, from the one table vehicles/fordTable.ts.
  const body = buildFordBody(
    { paint: blackPaint, steel: chassisSteel, leather: tuftedLeather, canvas: canvasTopMat, wood: hickoryWood, brass: polishedBrass, glass: glassMat },
    track
  );
  bodyGroup.add(body.group);

  // Front & Rear Solid Axles (parented to root so they track wheel hub travel accurately)
  const axleGeo = track(new THREE.CylinderGeometry(0.024, 0.024, 1.40, 12, 1, true)); // its ends are inside the hubs
  axleGeo.rotateZ(Math.PI / 2);
  const frontAxle = new THREE.Mesh(axleGeo, chassisSteel);
  frontAxle.position.set(0, FORD.wheel.radius, FORD.wheel.base / 2);
  root.add(frontAxle);

  const rearAxle = new THREE.Mesh(axleGeo, chassisSteel);
  rearAxle.position.set(0, FORD.wheel.radius, -FORD.wheel.base / 2);
  root.add(rearAxle);

  // Differential pumpkin housing on rear axle
  const diffMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 14, 12)), chassisSteel);
  diffMesh.position.set(0, FORD.wheel.radius, -FORD.wheel.base / 2);
  root.add(diffMesh);

  // 2. Brass Radiator & Engine Hood (True Hollow Bezel Frame -> Zero Z-Fighting). 1914: plain bonnet, no louvres (F-7).
  // C-154: the shell's outline is the bonnet's front section, level-topped (PANELS.radiatorShell).
  const shellSpec = PANELS.radiatorShell;
  const radGeo = track(
    new THREE.ExtrudeGeometry(radiatorShellShape(), {
      depth: shellSpec.depth,
      bevelEnabled: true,
      bevelSize: shellSpec.bevel,
      bevelThickness: shellSpec.bevel,
      bevelSegments: 1,
      curveSegments: 3,
    })
  );
  const radiatorShell = new THREE.Mesh(radGeo, polishedBrass);
  radiatorShell.position.set(0, shellSpec.baseY, shellSpec.z);
  radiatorShell.castShadow = true;
  bodyGroup.add(radiatorShell);

  // Radiator dark honeycomb core cleanly recessed inside the hollow brass bezel
  const coreMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(2 * shellSpec.opening.halfWidth + 0.012, shellSpec.opening.crownY - shellSpec.opening.sillY + 0.012, 0.05)),
    track(
      new THREE.MeshStandardMaterial({
        color: radiatorHoneycombTex ? 0xffffff : 0x1c1814,
        map: radiatorHoneycombTex ?? null,
        roughness: 0.78,
        metalness: 0.42,
      })
    )
  );
  const coreY = (shellSpec.opening.crownY + shellSpec.opening.sillY) / 2;
  coreMesh.position.set(0, coreY, FORD.radiator.front - 0.045);
  bodyGroup.add(coreMesh);

  // 4-blade brass cooling fan visible behind the front honeycomb grille aperture
  const coolingFan = new THREE.Group();
  coolingFan.position.set(0, coreY, FORD.radiator.front - 0.105);
  const fanHub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 12)), polishedBrass);
  fanHub.rotation.x = Math.PI / 2;
  coolingFan.add(fanHub);
  const bladeGeo = track(new THREE.BoxGeometry(0.065, 0.16, 0.008));
  for (let b = 0; b < 4; b++) {
    const arm = new THREE.Group();
    arm.rotation.z = (b * Math.PI) / 2;
    const blade = new THREE.Mesh(bladeGeo, polishedBrass);
    blade.position.y = 0.105;
    blade.rotation.y = 0.36;
    arm.add(blade);
    coolingFan.add(arm);
  }
  bodyGroup.add(coolingFan);

  // Radiator filler neck and cap (C-131 G21). 1913-16 stock cap: solid brass, low fin (parts catalogue T-3926-B,
  // secondary source; HISTORY row unverified until a dated 1914 photo). All period caps screw onto a 2 in (50.8 mm)
  // thread, so the neck is 50.8 mm across and about 2-1/2 in tall with three rivets at its base (Oct 1911). The cap
  // shows a narrow lip, a low dome and four short horns leaning in towards the crown, one pair across the car.
  // Sizes derived from the thread and photos, not measured (qa PENDING P-19).
  const radNeck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0254, 0.0262, 0.05, 18, 1, true)), polishedBrass);
  // The neck stands on the shell's crown (bevel included): 25 mm above PANELS.radiatorShell.crownY.
  const neckY = shellSpec.crownY + shellSpec.bevel + 0.01;
  const capZ = (FORD.radiator.front + FORD.radiator.back) / 2;
  radNeck.position.set(0, neckY, capZ);
  bodyGroup.add(radNeck);
  const neckRivetGeo = track(new THREE.SphereGeometry(0.0035, 6, 4));
  for (let r = 0; r < 3; r++) {
    const a = (r * Math.PI * 2) / 3 + Math.PI / 6;
    const rivet = new THREE.Mesh(neckRivetGeo, polishedBrass);
    rivet.position.set(Math.sin(a) * 0.0266, neckY - 0.019, capZ + Math.cos(a) * 0.0266);
    bodyGroup.add(rivet);
  }
  const radCap = new THREE.Group();
  radCap.name = 'radiator-cap-low-fin';
  radCap.position.set(0, neckY + 0.025, capZ);
  const capProfile = [
    [0.0272, 0],
    [0.0278, 0.003],
    [0.0274, 0.006],
    [0.0262, 0.009],
    [0.0232, 0.014],
    [0.0185, 0.0185],
    [0.0118, 0.0218],
    [0.0045, 0.0234],
    [0.0, 0.0236],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const capDome = new THREE.Mesh(track(new THREE.LatheGeometry(capProfile, 14)), polishedBrass);
  radCap.add(capDome);
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.0085, 0);
  finShape.quadraticCurveTo(0.0095, 0.009, 0.0045, 0.0165);
  finShape.lineTo(0.0, 0.0125);
  finShape.closePath();
  const finGeo = track(new THREE.ExtrudeGeometry(finShape, { depth: 0.0032, bevelEnabled: false }));
  finGeo.translate(0, 0, -0.0016);
  for (let f = 0; f < 4; f++) {
    const fin = new THREE.Group();
    fin.rotation.y = (f * Math.PI) / 2;
    const finMesh = new THREE.Mesh(finGeo, polishedBrass);
    // Fin root on the dome shoulder, its horn leaning in towards the crown.
    finMesh.position.set(0.0155, 0.007, 0);
    finMesh.rotation.z = 0.12;
    fin.add(finMesh);
    radCap.add(fin);
  }
  bodyGroup.add(radCap);

  // Hand Crank & Bearing Bracket under front radiator
  const crankBearing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.028, 0.028, 0.08, 10)), chassisSteel);
  crankBearing.rotation.x = Math.PI / 2;
  crankBearing.position.set(0, FORD.crank.y, FORD.crank.z - 0.08);
  bodyGroup.add(crankBearing);

  const handCrank = new THREE.Group();
  handCrank.position.set(0, FORD.crank.y, FORD.crank.z);
  const crankShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 8)), chassisSteel);
  crankShaft.rotation.x = Math.PI / 2;
  crankShaft.position.set(0, 0, -0.07);
  const crankArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 0.16, 0.025)), chassisSteel);
  crankArm.position.set(0, -0.07, 0.03);
  const crankHandle = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.016, 0.016, 0.08, 10)),
    instrumentHighlightMats.crank
  );
  crankHandle.rotation.x = Math.PI / 2;
  crankHandle.position.set(0, -0.14, 0.07);
  handCrank.add(crankShaft, crankArm, crankHandle);
  chassisGroup.add(handCrank);

  // Bonnet and mudguards (C-154): src/sim/modelTPanels.ts. The bonnet runs from the radiator shell back to the wooden
  // dash (C-131 G2: no metal cowl on a 1914 Touring; the scuttle came with the 1915 body). Plain, no louvres (F-7).
  const panels = buildTouringPanels({ bonnet: blackPaint, mudguards: fenderPaint }, track);
  bodyGroup.add(panels.bonnet, panels.mudguards);

  // On the dash board: ignition coil box and speedometer, seen from the driver's place.
  const dashBack = FORD.dash.back;
  const coilBox = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.18, 0.10)), hickoryWood);
  coilBox.position.set(0.14, 1.03, dashBack - 0.045);
  bodyGroup.add(coilBox);

  const switchPlate = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.08, 0.09, 0.02)),
    instrumentHighlightMats.ignition
  );
  switchPlate.position.set(0.14, 1.03, dashBack - 0.1);
  const switchKey = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.014, 0.036, 0.022)),
    instrumentHighlightMats.ignition
  );
  switchKey.position.set(0.14, 1.03, dashBack - 0.113);
  bodyGroup.add(switchPlate, switchKey);

  // Brass Stewart-Warner 1914 Speedometer on Dashboard facing Cockpit Driver (-Z)
  const dialCanvas = document.createElement('canvas');
  dialCanvas.width = 256;
  dialCanvas.height = 256;
  const dCtx = dialCanvas.getContext('2d')!;
  dCtx.fillStyle = '#f5eedc';
  dCtx.beginPath();
  dCtx.arc(128, 128, 122, 0, Math.PI * 2);
  dCtx.fill();
  dCtx.strokeStyle = '#33291e';
  dCtx.lineWidth = 4;
  for (let mph = 0; mph <= 45; mph += 5) {
    const ang = Math.PI * 0.75 + (mph / 45) * Math.PI * 1.5;
    const x1 = 128 + Math.cos(ang) * 90;
    const y1 = 128 + Math.sin(ang) * 90;
    const x2 = 128 + Math.cos(ang) * 112;
    const y2 = 128 + Math.sin(ang) * 112;
    dCtx.beginPath();
    dCtx.moveTo(x1, y1);
    dCtx.lineTo(x2, y2);
    dCtx.stroke();
    dCtx.fillStyle = '#241c13';
    dCtx.font = 'bold 20px Georgia, serif';
    dCtx.textAlign = 'center';
    dCtx.textBaseline = 'middle';
    dCtx.fillText(String(mph), 128 + Math.cos(ang) * 68, 128 + Math.sin(ang) * 68);
  }
  dCtx.fillStyle = '#735634';
  dCtx.font = 'bold 14px Georgia, serif';
  dCtx.fillText('MPH', 128, 174);
  const dialTex = track(new THREE.CanvasTexture(dialCanvas));
  dialTex.colorSpace = THREE.SRGBColorSpace;

  const speedoBezel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.064, 0.068, 0.032, 20)),
    instrumentHighlightMats.gauges
  );
  speedoBezel.rotation.x = Math.PI / 2;
  speedoBezel.position.set(-0.08, 1.07, dashBack - 0.014);
  const speedoFace = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.056, 20)),
    track(new THREE.MeshBasicMaterial({ map: dialTex }))
  );
  speedoFace.rotation.y = Math.PI;
  speedoFace.position.set(-0.08, 1.07, dashBack - 0.032);
  const speedometerNeedle = new THREE.Group();
  speedometerNeedle.position.set(-0.08, 1.07, dashBack - 0.035);
  const needleBlade = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.006, 0.044, 0.004)),
    track(new THREE.MeshBasicMaterial({ color: 0xb22a22 }))
  );
  needleBlade.position.set(0, 0.018, 0);
  speedometerNeedle.add(needleBlade);
  bodyGroup.add(speedoBezel, speedoFace, speedometerNeedle);

  // C-131 G5: no ammeter on a 1914 Touring (magneto ignition, no battery; F-11). The rig keeps a detached needle
  // group so callers need no change; it is never added to the car.
  const ammeterNeedle = new THREE.Group();

  // C-131 G6: no wiper (not standard equipment in 1914, F-9). Detached group kept for the rig; never added.
  const wiperPivot = new THREE.Group();

  // C-131 G12 (findings F-8, A-f): in fine weather the black hood is folded down behind the back seat; up in rain and snow.
  const setTopUp = (up: boolean) => {
    body.hoodUp.visible = up;
    body.hoodDown.visible = !up;
  };
  setTopUp(false);

  // 6. The mudguards are built with the bonnet above (mud-tintable; the running boards are among the fittings below).

  // 7. Gas and kerosene lamps, generator, Ford script and running boards (C-131 G8, G10, G11)
  const fittings = buildTouringFittings({ brass: polishedBrass, glass: glassMat, boards: fenderPaint }, track);
  bodyGroup.add(fittings.group);
  chassisGroup.add(...fittings.headBeams);
  const { headlights, headlightBulbs, headlightCones } = fittings;

  // 8. Right-Hand Drive (NZ) Steering Column, Pedals & Handbrake Lever
  // 1914: wooden rim and iron spider both painted black, black column tube; only the spark and throttle levers are
  // brass (HISTORY.md H-072, src/sim/steeringWheel.ts).
  const blackEnamel = track(new THREE.MeshStandardMaterial({ color: 0x141312, roughness: 0.38, metalness: 0.15 }));
  const blackRim = track(new THREE.MeshStandardMaterial({ color: 0x0f0e0d, roughness: 0.3, metalness: 0.0 }));
  // Column from the steering box up to the hub (STEERING_MOUNT); the wheel and quadrant hang off the same axis.
  const steerAxis = columnAxis();
  const columnLen = STEERING_MOUNT.wheelAlongColumn - STEERING_WHEEL.dish;
  const column = new THREE.Mesh(
    track(new THREE.CylinderGeometry(STEERING_MOUNT.columnRadius, STEERING_MOUNT.columnRadius, columnLen, 18)),
    blackEnamel
  );
  column.position.copy(STEERING_MOUNT.columnFoot).addScaledVector(steerAxis, columnLen / 2);
  column.rotation.x = -STEERING_MOUNT.tilt;
  /** What stands still in the cab: the column and the floor plate with its slots. */
  const cabFixtures = new THREE.Group();
  cabFixtures.name = 'cab-fixtures';
  cabFixtures.add(column);
  cab.add(cabFixtures);

  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'steering-wheel';
  steeringWheel.position.copy(wheelCentre());
  steeringWheel.rotation.x = -STEERING_MOUNT.tilt;
  const riders = createRiderTiers();
  buildSteeringWheel(steeringWheel, { rim: blackRim, spider: blackEnamel, nut: blackEnamel }, track);
  joinStillParts(steeringWheel).forEach(track); // here, because the next line gives each of its meshes a shape for the distance
  riders.addFitting(steeringWheel);
  cab.add(steeringWheel);

  // Steering Column Quadrant + Spark Advance (Left/+X) & Hand Throttle (Right/-X) Levers. C-131 G16 (Gilles's
  // reference, qa PENDING P-19): a small dark notched sector tucked under the hub, and two flat black levers with
  // ball ends lying just under the rim plane; no brass half-ring. Pivots and control motion are unchanged.
  const quadrantGroup = new THREE.Group();
  quadrantGroup.position.copy(wheelCentre()).addScaledVector(steerAxis, -STEERING_MOUNT.quadrantBelowWheel);
  quadrantGroup.rotation.x = -STEERING_MOUNT.tilt;
  instrumentHighlightMats.sparkThrottle.color.setHex(0x141312);
  instrumentHighlightMats.sparkThrottle.metalness = 0.15;
  instrumentHighlightMats.sparkThrottle.roughness = 0.38;
  const sectorShape = new THREE.Shape();
  const SECTOR_R = 0.062;
  const NOTCHES = 15;
  sectorShape.moveTo(SECTOR_R, 0);
  for (let n = 0; n <= NOTCHES * 2; n++) {
    const a = (n / (NOTCHES * 2)) * Math.PI;
    const r = n % 2 === 0 ? SECTOR_R : SECTOR_R - 0.004;
    sectorShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  sectorShape.lineTo(-0.018, 0);
  sectorShape.absarc(0, 0, 0.018, Math.PI, 2 * Math.PI, false);
  sectorShape.closePath();
  const quadrantSector = new THREE.Mesh(
    track(new THREE.ExtrudeGeometry(sectorShape, { depth: 0.005, bevelEnabled: false, curveSegments: 6 })),
    instrumentHighlightMats.sparkThrottle
  );
  // Shape +Y -> wheel 12 o'clock (+Z); the plate lies just below the levers.
  quadrantSector.rotation.x = Math.PI / 2;
  quadrantSector.position.y = -0.016;
  quadrantGroup.add(quadrantSector);

  const leverBarGeo = track(new THREE.BoxGeometry(0.128, 0.005, 0.011));
  const leverKnobGeo = track(new THREE.SphereGeometry(0.0105, 14, 10));

  const sparkLeverPivot = new THREE.Group();
  sparkLeverPivot.position.set(0.014, -0.01, 0);
  const sparkRod = new THREE.Mesh(leverBarGeo, instrumentHighlightMats.sparkThrottle);
  sparkRod.position.set(0.066, 0, 0);
  const sparkKnob = new THREE.Mesh(leverKnobGeo, instrumentHighlightMats.sparkThrottle);
  sparkKnob.position.set(0.134, 0, 0);
  sparkLeverPivot.add(sparkRod, sparkKnob);

  const throttleLeverPivot = new THREE.Group();
  throttleLeverPivot.position.set(-0.014, -0.01, 0);
  const throttleRod = new THREE.Mesh(leverBarGeo, instrumentHighlightMats.sparkThrottle);
  throttleRod.position.set(-0.066, 0, 0);
  const throttleKnob = new THREE.Mesh(leverKnobGeo, instrumentHighlightMats.sparkThrottle);
  throttleKnob.position.set(-0.134, 0, 0);
  throttleLeverPivot.add(throttleRod, throttleKnob);

  quadrantGroup.add(sparkLeverPivot, throttleLeverPivot);
  cab.add(quadrantGroup);

  // 3 Floor Pedals (C = Low, R = Reverse, B = Brake)
  const pedalGeo = track(new THREE.BoxGeometry(0.06, 0.14, 0.025));
  const pedalLow = new THREE.Mesh(pedalGeo, instrumentHighlightMats.pedals);
  pedalLow.position.set(-0.14, 0.56, 0.06);
  pedalLow.rotation.x = -0.35;
  const pedalReverse = new THREE.Mesh(pedalGeo, instrumentHighlightMats.pedals);
  pedalReverse.position.set(-0.23, 0.56, 0.06);
  pedalReverse.rotation.x = -0.35;
  const pedalBrake = new THREE.Mesh(pedalGeo, instrumentHighlightMats.pedals);
  pedalBrake.position.set(-0.32, 0.56, 0.06);
  pedalBrake.rotation.x = -0.35;
  cab.add(pedalLow, pedalReverse, pedalBrake);
  // C-131 G14 (qa PENDING P-19, Gilles's TFLclassics floor frame): each pad sits on an arm that rises through a slot
  // in a black floor plate; three cross ribs on the pad face. Arms and ribs are children, so they move with the pad
  // and the feet (driverRig placeFoot) keep the same targets.
  const pedalArmGeo = track(new THREE.BoxGeometry(0.022, 0.15, 0.014));
  const pedalRibGeo = track(new THREE.BoxGeometry(0.062, 0.007, 0.006));
  [pedalLow, pedalReverse, pedalBrake].forEach((pad) => {
    const arm = new THREE.Mesh(pedalArmGeo, chassisSteel);
    arm.position.set(0, -0.135, 0.004);
    pad.add(arm);
    for (let r = -1; r <= 1; r++) {
      const rib = new THREE.Mesh(pedalRibGeo, chassisSteel);
      rib.position.set(0, r * 0.04, -0.0155);
      pad.add(rib);
    }
  });
  const pedalPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.29, 0.008, 0.2)), chassisSteel);
  pedalPlate.position.set(-0.23, 0.504, 0.1);
  cabFixtures.add(pedalPlate);
  const pedalSlotGeo = track(new THREE.BoxGeometry(0.03, 0.002, 0.15));
  const pedalSlotMat = track(new THREE.MeshBasicMaterial({ color: 0x050505 }));
  [-0.14, -0.23, -0.32].forEach((sx) => {
    const slot = new THREE.Mesh(pedalSlotGeo, pedalSlotMat);
    slot.position.set(sx, 0.509, 0.1);
    cabFixtures.add(slot);
  });

  // Outer Handbrake & Clutch Lever
  const handbrakeLever = new THREE.Group();
  handbrakeLever.position.set(-0.43, 0.50, -0.05);
  const hbShaft = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.014, 0.016, 0.46, 8)),
    chassisSteel
  );
  hbShaft.position.set(0, 0.22, 0);
  // C-131 G15 (P-19 floor frame): a tall black lever outboard of the pedals with a flat grip, no brass.
  instrumentHighlightMats.handbrake.color.setHex(0x141312);
  instrumentHighlightMats.handbrake.metalness = 0.2;
  instrumentHighlightMats.handbrake.roughness = 0.45;
  const hbGrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.02, 0.085, 0.05)), instrumentHighlightMats.handbrake);
  hbGrip.position.set(0, 0.47, 0);
  handbrakeLever.add(hbShaft, hbGrip);
  cab.add(handbrakeLever);

  // 9. Four 30x3.5" Wooden Artillery Spoked Wheels
  const tireGeo = track(new THREE.TorusGeometry(0.325, 0.055, 8, 32));
  tireGeo.rotateY(Math.PI / 2);
  const rimGeo = track(new THREE.TorusGeometry(0.275, 0.022, 5, 28));
  rimGeo.rotateY(Math.PI / 2);
  const spokeGeo = track(new THREE.CylinderGeometry(0.011, 0.015, 0.52, 8, 1, true));
  const hubGeo = track(new THREE.CylinderGeometry(0.052, 0.058, 0.14, 14));
  hubGeo.rotateZ(Math.PI / 2);
  const capGeo = track(new THREE.CylinderGeometry(0.036, 0.042, 0.05, 12));
  capGeo.rotateZ(Math.PI / 2);

  const { trackHalf, radius: axleY, base } = FORD.wheel;
  const axleZ = base / 2;
  const wheelPositions: [number, number, number][] = [
    [trackHalf, axleY, axleZ], // FL
    [-trackHalf, axleY, axleZ], // FR
    [trackHalf, axleY, -axleZ], // RL
    [-trackHalf, axleY, -axleZ], // RR
  ];

  const wheelHubs: THREE.Group[] = [];
  const wheelSpinGroups: THREE.Group[] = [];
  const frontKnuckles: THREE.Group[] = [];
  const wheelDress: THREE.Group[] = [];

  wheelPositions.forEach(([wx, wy, wz], idx) => {
    const hubGroup = new THREE.Group();
    hubGroup.position.set(wx, wy, wz);
    root.add(hubGroup);
    wheelHubs.push(hubGroup);

    const steerGroup = new THREE.Group();
    hubGroup.add(steerGroup);
    if (idx < 2) {
      frontKnuckles.push(steerGroup);
    }

    const spinGroup = new THREE.Group();
    steerGroup.add(spinGroup);
    wheelSpinGroups.push(spinGroup);

    const dress = new THREE.Group();
    spinGroup.add(dress);
    wheelDress.push(dress);

    const tire = new THREE.Mesh(tireGeo, darkRubber);
    tire.castShadow = true;
    dress.add(tire);

    const rim = new THREE.Mesh(rimGeo, blackPaint);
    dress.add(rim);

    // 12 hickory spokes, painted black in 1914 (C-131 G3, F-11); brass Ford hub cap below
    for (let s = 0; s < 6; s++) {
      const sp = new THREE.Mesh(spokeGeo, blackPaint);
      sp.rotation.x = (s * Math.PI) / 6;
      dress.add(sp);
    }

    const hub = new THREE.Mesh(hubGeo, blackPaint);
    dress.add(hub);

    const cap = new THREE.Mesh(capGeo, polishedBrass);
    cap.position.x = wx > 0 ? 0.07 : -0.07;
    dress.add(cap);
  });

  const joinParts = () => {
    const up = body.hoodUp.visible;
    body.hoodUp.visible = body.hoodDown.visible = true; // what is hidden is left out of the joining
    // Each of these moves, or is shown and hidden, as one piece: its own parts are joined, and it stays apart from the rest.
    const pieces = [
      body.hoodUp, body.hoodDown, coolingFan, speedometerNeedle, handCrank, sparkLeverPivot, throttleLeverPivot, handbrakeLever,
      pedalLow, pedalReverse, pedalBrake, ...wheelDress,
    ];
    for (const root of [...pieces, cabFixtures]) joinStillParts(root).forEach(track);
    for (const piece of pieces) piece.userData.moves = true;
    joinStillParts(bodyGroup).forEach(track);
    setTopUp(up);
  };

  // 10. 1914 Kiwi Farmer Driver + Mechanic Arthur Tour Driver + Player Passenger + Handover Rigs
  const driverPool = track(createCharacterPool());
  const driverRig = driverPool.buildKiwiFarmerDriver(cab, steeringWheel, 'farmer');
  const arthurDriverRig = driverPool.buildKiwiFarmerDriver(cab, steeringWheel, 'mechanic');
  arthurDriverRig.root.visible = false;
  const driverSeat = new THREE.Group();
  driverSeat.position.y = FORD.sitUp;
  cab.add(driverSeat);
  driverSeat.add(driverRig.root, arthurDriverRig.root);

  // The player on the back seat during Arthur's Pre-Race guided lap (LESSON_SEAT; their partner beside them is company.ts's)
  const playerPassengerRig = driverPool.buildHuman('farmer', 0, {
    seated: true,
    splitFirstPersonArms: true,
  });
  playerPassengerRig.group.position.copy(LESSON_SEAT.at);
  playerPassengerRig.group.visible = false;
  chassisGroup.add(playerPassengerRig.group);

  // Standing handover rigs (visible only during the kerbside seat swap at arrival line)
  const handoverArthurRig = driverPool.buildHuman('mechanic', 0);
  handoverArthurRig.group.visible = false;
  chassisGroup.add(handoverArthurRig.group);

  const handoverPlayerRig = driverPool.buildHuman('farmer', 0);
  handoverPlayerRig.group.visible = false;
  chassisGroup.add(handoverPlayerRig.group);

  let activeOccupantMode: 'player-driver' | 'arthur-driver' | 'handover' = 'player-driver';
  let activeFirstPerson = false;

  // U-035 / C-095: swap both drivers for the skinned Blender figures (tools/assets/specs/driver-*.json) once the
  // GLBs have loaded; the primitive rigs above stay as the fallback (Node tests, offline, failed fetch).
  const adoptDriverModel = (who: 'player' | 'arthur', model: { scene: THREE.Object3D; animations?: THREE.AnimationClip[] }) => {
    const driver = adoptSkinnedDriver(
      who === 'player' ? driverRig : arthurDriverRig,
      model,
      cab,
      steeringWheel,
      who === 'player' && activeOccupantMode === 'player-driver' && activeFirstPerson
    );
    riders.add(driver.figure);
    return driver;
  };
  let wanted: PersonFigure | null = null;
  const setPlayer = (person: PersonFigure) => {
    if (person === wanted) return;
    wanted = person;
    if (!driverRig.skinned) standInFor(person.model, driverRig.root, playerPassengerRig.group, handoverPlayerRig.group);
    loadModel(person.model).then(
      (m) => {
        if (person !== wanted) return; // somebody else was chosen meanwhile
        for (const old of [driverRig.skinned?.figure, playerPassenger?.figure.root, playerWalker?.root]) if (old) letGo(old);
        adoptDriverModel('player', m);
        seatPlayerBehindArthur(m, person);
        walkPlayerRoundTheCar(m);
      },
      () => undefined
    );
  };
  /** Takes a figure out of the car. Its shapes and picture belong to the model and stay for the next copy. */
  const letGo = (figure: THREE.Object3D) => {
    riders.remove(figure);
    figure.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && (o as THREE.SkinnedMesh).skeleton.dispose());
    figure.removeFromParent();
  };
  let arthurOnFoot: SkinnedFigure | null = null;
  standInFor('driver-arthur-1914', arthurDriverRig.root, handoverArthurRig.group);
  loadModel('driver-arthur-1914').then(
    (m) => {
      adoptDriverModel('arthur', m);
      arthurOnFoot = attachSkinnedFigure(handoverArthurRig, m, 'walk', { offset: new THREE.Vector3(), scale: 1, layer: ['head'] });
      riders.add(arthurOnFoot.root, true);
    },
    () => undefined
  );

  // The player is the same person behind Arthur on his tour and walking round to the wheel after it.
  let playerPassenger: { figure: SkinnedFigure; setHeadHidden: (hidden: boolean) => void } | null = null;
  const seatPlayerBehindArthur = (model: LoadedModel, person: PersonFigure) => {
    const figure = attachSkinnedFigure(playerPassengerRig, model, 'sitLap', seatPerson(person, LESSON_SEAT, playerPassengerRig.group.position));
    settleShape(figure.root, true);
    const skins: THREE.SkinnedMesh[] = [];
    figure.root.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && skins.push(o as THREE.SkinnedMesh));
    playerPassenger = { figure, setHeadHidden: splitHead(skins).setHeadHidden };
    riders.add(figure.root);
    setOccupantMode(activeOccupantMode, activeFirstPerson);
  };
  let playerWalker: SkinnedFigure | null = null;
  const walkPlayerRoundTheCar = (model: LoadedModel) => {
    playerWalker = attachSkinnedFigure(handoverPlayerRig, model, 'walk', { offset: new THREE.Vector3(), scale: 1, layer: ['head'] });
    settleShape(playerWalker.root, false);
    riders.add(playerWalker.root, true);
  };
  let occupantsAt = 0;
  let swapWalkedM = 0;
  let arthurWalkedM = 0;

  const setOccupantMode = (
    mode: 'player-driver' | 'arthur-driver' | 'handover',
    isFirstPerson: boolean
  ) => {
    activeOccupantMode = mode;
    activeFirstPerson = isFirstPerson;
    driverRig.root.visible = mode === 'player-driver';
    arthurDriverRig.root.visible = mode === 'arthur-driver';
    playerPassengerRig.group.visible = mode === 'arthur-driver';
    handoverArthurRig.group.visible = mode === 'handover';
    handoverPlayerRig.group.visible = mode === 'handover';

    driverRig.setFirstPersonMode(mode === 'player-driver' && isFirstPerson);
    arthurDriverRig.setFirstPersonMode(false);
    // In first-person passenger tour view, hide player's own head/torso so it doesn't clip the camera
    const insidePlayer = mode === 'arthur-driver' && isFirstPerson;
    playerPassenger?.setHeadHidden(insidePlayer);
    playerPassengerRig.bodyAndHeadGroup.visible = !playerPassenger && !insidePlayer;
    playerPassengerRig.armsGroup.visible = !playerPassenger;
    // In first-person handover view, hide walking player body so camera rides cleanly around the car
    handoverPlayerRig.group.visible = mode === 'handover' && !isFirstPerson;
  };

  const updateOccupants = (
    speedMps: number,
    roll: number,
    steerAngle: number,
    elapsed: number,
    headYaw: number,
    headPitch: number,
    handoverT: number
  ) => {
    const dt = THREE.MathUtils.clamp(elapsed - occupantsAt, 0, 0.1);
    occupantsAt = elapsed;
    if (activeOccupantMode === 'player-driver') {
      driverRig.updatePose(steeringWheel, speedMps, roll, steerAngle, elapsed, headYaw, headPitch);
    } else if (activeOccupantMode === 'arthur-driver') {
      // Arthur sits at the right-hand wheel looking ahead and occasionally glancing warmly left toward the player
      const arthurGlance = Math.sin(elapsed * 0.9) > 0.68 ? 0.34 : 0;
      arthurDriverRig.updatePose(steeringWheel, speedMps, roll, steerAngle, elapsed, arthurGlance, 0);
      const roadVib = Math.max(0, Math.sin(elapsed * 22) * Math.min(0.012, speedMps * 0.0012));
      playerPassengerRig.group.position.y = LESSON_SEAT.at.y + roadVib;
      playerPassengerRig.group.rotation.z = THREE.MathUtils.clamp(-roll * 0.25 - steerAngle * 0.06, -0.04, 0.04);
      playerPassengerRig.headPivot.rotation.y = THREE.MathUtils.clamp(headYaw, -1.35, 1.35);
      playerPassengerRig.headPivot.rotation.x = -THREE.MathUtils.clamp(headPitch, -0.55, 0.55);
      if (playerPassengerRig.leftArm && playerPassengerRig.rightArm) {
        // leftArm is on passenger's -X (driver) side: tuck both arms gently inward onto lap clear of leftSide & Arthur
        playerPassengerRig.leftArm.rotation.x = -0.56;
        playerPassengerRig.leftArm.rotation.z = 0.14;
        playerPassengerRig.leftElbow.rotation.x = -0.92;
        playerPassengerRig.rightArm.rotation.x = -0.58;
        playerPassengerRig.rightArm.rotation.z = -0.14;
        playerPassengerRig.rightElbow.rotation.x = -0.82;
      }
      playerPassenger?.figure.update(dt);
    } else {
      // Animated kerbside seat-swap handover (t: 0..1)
      const t = THREE.MathUtils.clamp(handoverT, 0, 1);
      const stepStride = Math.sin(t * Math.PI * 6) * 0.55;

      // Arthur steps out right (-X) onto the kerb, then turns to the car and waves.
      const arthur = arthurSteppingOut(t);
      handoverArthurRig.group.position.set(arthur.x, 0.04, arthur.z);
      handoverArthurRig.group.rotation.y = arthur.yaw;
      const aWalk = arthur.arrived ? 0 : stepStride;
      handoverArthurRig.leftLeg.rotation.x = aWalk;
      handoverArthurRig.rightLeg.rotation.x = -aWalk;
      handoverArthurRig.rightArm.rotation.x = arthur.arrived ? -2.3 + Math.sin(elapsed * 7) * 0.25 : -aWalk * 0.6;
      handoverArthurRig.leftArm.rotation.x = aWalk * 0.6;
      const arthurStepM = arthur.walkedM - arthurWalkedM;
      arthurWalkedM = arthur.walkedM;
      if (arthur.arrived) arthurOnFoot?.play('wave');
      else if (arthurStepM > 0) arthurOnFoot?.walk(arthurStepM);
      arthurOnFoot?.update(dt);

      // The player steps down on the left and walks round the bonnet to the wheel (seatSwap.ts), the legs by the ground covered.
      if (!activeFirstPerson) {
        const place = playerOnFoot(t);
        handoverPlayerRig.group.position.set(place.x, 0.04, place.z);
        handoverPlayerRig.group.rotation.y = place.yaw;
        handoverPlayerRig.leftLeg.rotation.x = stepStride;
        handoverPlayerRig.rightLeg.rotation.x = -stepStride;
        handoverPlayerRig.leftArm.rotation.x = -stepStride * 0.65;
        handoverPlayerRig.rightArm.rotation.x = stepStride * 0.65;
        const stepM = place.walkedM - swapWalkedM;
        swapWalkedM = place.walkedM;
        if (stepM > 0) playerWalker?.walk(stepM);
        else playerWalker?.play('idle');
        playerWalker?.update(dt);
      }
    }
  };

  const setHighlightedInstrument = (key: ModelTInstrumentKey | null, elapsed: number) => {
    const pulse = 0.55 + Math.sin(elapsed * 5.2) * 0.38;
    const keys: ModelTInstrumentKey[] = ['ignition', 'sparkThrottle', 'crank', 'pedals', 'handbrake', 'gauges'];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const mat = instrumentHighlightMats[k];
      if (k === key) {
        mat.emissive.setHex(0xe8b444);
        mat.emissiveIntensity = pulse;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }
  };

  return {
    root,
    chassisGroup,
    bodyGroup,
    cab,
    driverSeat,
    wheelDress,
    headBeams: fittings.headBeams,
    wheelHubs: wheelHubs as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
    wheelSpinGroups: wheelSpinGroups as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
    frontKnuckles: frontKnuckles as [THREE.Group, THREE.Group],
    frontAxle,
    rearAxle,
    diffMesh,
    steeringWheel,
    sparkLeverPivot,
    throttleLeverPivot,
    handCrank,
    handbrakeLever,
    speedometerNeedle,
    ammeterNeedle,
    wiperPivot,
    fenderPaint,
    setSky: (sky) => {
      for (const paint of [blackPaint, fenderPaint]) paint.envMap = sky;
    },
    fenderMud,
    driverRig,
    arthurDriverRig,
    adoptDriverModel,
    riders,
    setPlayer,
    pedals: {
      low: pedalLow,
      reverse: pedalReverse,
      brake: pedalBrake,
    },
    headlights,
    headlightBulbs,
    headlightCones,
    coolingFan,
    setHighlightedInstrument,
    setTopUp,
    joinParts,
    setLamps: fittings.setLamps,
    fittingBounds: fittings.partBounds,
    panelBounds: panels.partBounds,
    bodyBounds: body.partBounds,
    setOccupantMode,
    updateOccupants,
    getSeatAuditRefs: () => ({
      cabMeshes: { ...body.room, canopyRoof: body.hoodUp, wsGlass: body.pane },
      occupants: [
        { id: 'driverRig', group: driverRig.root, bodyAndHeadGroup: driverRig.bodyAndHeadGroup },
        { id: 'arthurDriverRig', group: arthurDriverRig.root, bodyAndHeadGroup: arthurDriverRig.bodyAndHeadGroup },
        {
          id: 'playerPassengerRig',
          group: playerPassengerRig.group,
          bodyAndHeadGroup: (playerPassenger?.figure.root as THREE.Group | undefined) ?? playerPassengerRig.bodyAndHeadGroup,
          armsGroup: playerPassengerRig.armsGroup,
        },
      ],
    }),
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
