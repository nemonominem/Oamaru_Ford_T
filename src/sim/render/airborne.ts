// What the viewport plugs in: road dust (C-120) and chimney smoke (C-113), one pool and one draw call each, one wind.
import * as THREE from 'three';
import type { EnvironmentState } from '../types';
import { getRenderedGroundHeight, getTerrainHeightAndSurface } from '../terrain';
import { createChimneySmoke, type Chimney } from './chimneySmoke';
import { createDustSystem, type RoadMover, type TrafficMover } from './dustSystem';
import { createPuffMaterial, createPuffMesh, puffLight } from './puffMesh';
import { createPipeSmoke } from './pipeSmoke';
import { PUFF_BUDGET, createPuffPool } from './puffPool';

export interface AirborneFrame {
  dt: number;
  env: EnvironmentState;
  player: RoadMover | null;
  traffic: readonly TrafficMover[];
  /** The bowl of a lit tobacco pipe. */
  pipe: THREE.Vector3 | null;
  camera: THREE.Camera;
  /** The player drives by this view, so dust may not hide the road (not the film camera). */
  drivingView: boolean;
  sun: THREE.DirectionalLight;
  fill: THREE.HemisphereLight;
  horizon: THREE.Color;
}

export function createAirborne(scene: THREE.Scene, chimneys: readonly Chimney[], machine: keyof typeof PUFF_BUDGET) {
  const material = createPuffMaterial();
  const dustPool = createPuffPool(PUFF_BUDGET[machine]);
  const smokePool = createPuffPool(PUFF_BUDGET[machine]);
  const dustMesh = createPuffMesh(dustPool, material, 'road dust');
  const smokeMesh = createPuffMesh(smokePool, material, 'chimney smoke');
  scene.add(dustMesh.mesh, smokeMesh.mesh);
  const dust = createDustSystem(dustPool, {
    surfaceAt: (x, z) => getTerrainHeightAndSurface(x, z, true).surface,
    heightAt: getRenderedGroundHeight,
  });
  const smoke = createChimneySmoke(smokePool, chimneys);
  const pipeSmoke = createPipeSmoke(dustPool);
  const eye = new THREE.Vector3();
  const forward = new THREE.Vector3();

  return {
    update: (f: AirborneFrame) => {
      f.camera.getWorldPosition(eye);
      f.camera.getWorldDirection(forward);
      puffLight(f.sun, f.fill, f.horizon, material.uniforms.light.value as THREE.Color);
      if (f.dt > 0) dust.update(f.player, f.traffic, f.env, eye, f.dt);
      pipeSmoke.update(f.pipe, f.player ? Math.hypot(f.player.vx, f.player.vz) : 0, eye, f.dt);
      dustPool.step(f.dt, f.env.windMps);
      if (f.drivingView) dustPool.keepViewClear(eye, forward, f.dt);
      smoke.update(f.env, eye, forward, f.dt);
      dustMesh.upload();
      smokeMesh.upload();
    },
    /** A scene was loaded or the game restarted: clear air, fires as the clock has them. */
    clear: (seed: number) => {
      dustPool.clear(seed);
      smokePool.clear(seed);
      dust.clear();
      smoke.clear();
    },
    counts: () => ({ dust: dustPool.alive(), smoke: smokePool.alive(), flues: smoke.flues(), poolSize: dustPool.size }),
    dispose: () => {
      scene.remove(dustMesh.mesh, smokeMesh.mesh);
      dustMesh.dispose();
      smokeMesh.dispose();
      (material.uniforms.lumps.value as THREE.Texture).dispose();
      material.dispose();
    },
  };
}
