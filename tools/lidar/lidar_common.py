"""Shared repo paths and null-safe evidence helpers for the tried LiDAR scripts."""
from pathlib import Path
import hashlib
import json
import os

REPO = Path(__file__).resolve().parents[2]


def _from_repo(value, default):
    path = Path(value or default).expanduser()
    return path if path.is_absolute() else REPO / path


OUT_ROOT = _from_repo(os.environ.get('OAMARU_LIDAR_OUT'), 'sheets/lidar-elevation-baseline')
DEM_DIR = _from_repo(
    os.environ.get('OAMARU_LIDAR_DEM_DIR'),
    'handover/lds-otago-coastal-catchments-lidar-1m-dem-2021-GTiff',
)
OUT_ROOT.mkdir(parents=True, exist_ok=True)


def assert_output_outside_dem(out_root=OUT_ROOT, dem_dir=DEM_DIR):
    """Refuse to place generated evidence inside the read-only raw-tile directory."""
    out, dem = Path(out_root).resolve(), Path(dem_dir).resolve()
    if out == dem or dem in out.parents:
        raise ValueError(f'output directory must be outside the raw DEM directory: {out} vs {dem}')


def output_path(name):
    """Return an output beneath OUT_ROOT; create its parent, never the DEM directory."""
    path = OUT_ROOT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def assert_same_keys(expected, actual, label):
    """Assert exact key sets and print a useful symmetric difference on failure."""
    expected_set, actual_set = set(expected), set(actual)
    if expected_set != actual_set or len(actual) != len(actual_set):
        raise AssertionError(
            f'{label}: key mismatch expected {len(expected_set)} actual {len(actual_set)} '
            f'rows {len(actual)} symmetric-difference {sorted(expected_set ^ actual_set)[:8]}'
        )


def geometry_hash(box):
    """The tried footpath key: SHA256 of four corners rounded to 6 decimals, 12 hex chars."""
    signature = json.dumps(
        [[round(v, 6) for v in point] for point in box], separators=(',', ':')
    )
    return hashlib.sha256(signature.encode()).hexdigest()[:12]


GEOMETRY_HASH_WARNING = (
    'footpath keys are geometry hashes: any geometry edit can rename keys; '
    'regenerate raw exports, targets, heights, merge, DEM samples, join, focus, '
    'corrections and sheets in full, and assert exact key sets at every join'
)


def within_margin(delta, margin):
    """True/False for numeric inputs, None when either is missing; never coerce null to 0."""
    if delta is None or margin is None:
        return None
    return abs(delta) <= margin


def margin_excess(delta, margin):
    """abs(delta) - margin, or None when either input is missing."""
    if delta is None or margin is None:
        return None
    return abs(delta) - margin
