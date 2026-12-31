import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root: tools/lidar/paths.mts -> ../../ . */
export const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** Resolve a repo-relative or absolute path without depending on the caller's cwd. */
export function fromRepo(path: string): string {
  return resolve(REPO_ROOT, path);
}

/** All generated evidence stays outside the repository's tracked source tables. */
export const OUT_ROOT = fromRepo(
  process.env.OAMARU_LIDAR_OUT ?? 'sheets/lidar-elevation-baseline',
);

/** Read-only DEM location. Scripts never write here and tests never require it. */
export const DEM_DIR = fromRepo(
  process.env.OAMARU_LIDAR_DEM_DIR ??
    'handover/lds-otago-coastal-catchments-lidar-1m-dem-2021-GTiff',
);

/** OUT keeps the tried script interface; otherwise write beneath OUT_ROOT. */
export function outputPath(name: string): string {
  const path = process.env.OUT ? fromRepo(process.env.OUT) : resolve(OUT_ROOT, name);
  mkdirSync(dirname(path), { recursive: true });
  return path;
}
