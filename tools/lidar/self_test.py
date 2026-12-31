"""DEM-free regression tests for the versioned LiDAR helpers; run with python3, NumPy and Pillow."""
import hashlib
import json
import os
from pathlib import Path
import tempfile
import unittest

TEMP = tempfile.TemporaryDirectory(prefix='oamaru-lidar-self-test-')
os.environ['OAMARU_LIDAR_OUT'] = str(Path(TEMP.name) / 'out')
os.environ['OAMARU_LIDAR_DEM_DIR'] = str(Path(TEMP.name) / 'dem')
Path(os.environ['OAMARU_LIDAR_DEM_DIR']).mkdir(parents=True, exist_ok=True)

from lidar_common import (  # noqa: E402
    REPO, GEOMETRY_HASH_WARNING, assert_output_outside_dem, assert_same_keys,
    geometry_hash, margin_excess, within_margin,
)
from correction_rules import blocks_for, codes_for  # noqa: E402
from sheet_runtime import load_check_sheet_renderer  # noqa: E402


def row(ident, kind='road', key=None, focus=None, flags=None, plan=None, world=None, extra=None):
    return {
        'id': ident, 'kind': kind, 'key': key or f'current-road:{ident}:centre',
        'focus': focus or [], 'flags': flags or [], 'plan': plan or [0, 0],
        'world': world or [0, 0], 'extra': extra or {},
    }


class LidarHelpersTest(unittest.TestCase):
    def test_null_margins_never_become_zero(self):
        self.assertIsNone(within_margin(0, None))
        self.assertIsNone(within_margin(None, 0))
        self.assertIsNone(margin_excess(0, None))
        self.assertIsNone(margin_excess(None, 0))
        self.assertTrue(within_margin(0, 0))
        self.assertTrue(within_margin(0.1, 0.2))
        self.assertFalse(within_margin(0.3, 0.2))
        self.assertAlmostEqual(margin_excess(-0.3, 0.2), 0.1)

    def test_shared_fixture_partition(self):
        rows = json.loads((REPO / 'tests/fixtures/lidar/margin-rows.json').read_text())
        for row_ in rows:
            within = within_margin(row_['delta'], row_['margin'])
            actual = None if within is None else 'within' if within else 'beyond'
            self.assertEqual(actual, row_['expected'], row_['key'])
            if row_['margin'] is None:
                self.assertIsNone(row_['margin'], row_['key'])

    def test_exact_key_sets_and_duplicates(self):
        assert_same_keys({'a', 'b'}, ['a', 'b'], 'complete')
        with self.assertRaises(AssertionError):
            assert_same_keys({'a', 'b'}, ['a'], 'missing')
        with self.assertRaises(AssertionError):
            assert_same_keys({'a'}, ['a', 'a'], 'duplicate')

    def test_geometry_hash_and_warning(self):
        box = [[0, 0], [1, 0], [1, 2], [0, 2]]
        signature = json.dumps(box, separators=(',', ':'))
        expected = hashlib.sha256(signature.encode()).hexdigest()[:12]
        self.assertEqual(geometry_hash(box), expected)
        self.assertEqual(geometry_hash(box), geometry_hash(box))
        changed = [[0, 0], [1.000001, 0], [1, 2], [0, 2]]
        self.assertNotEqual(geometry_hash(box), geometry_hash(changed))
        self.assertIn('regenerate raw exports', GEOMETRY_HASH_WARNING)

    def test_output_guard(self):
        root = Path(TEMP.name)
        assert_output_outside_dem(root / 'out', root / 'dem')
        with self.assertRaises(ValueError):
            assert_output_outside_dem(root / 'dem', root / 'dem')
        with self.assertRaises(ValueError):
            assert_output_outside_dem(root / 'dem' / 'nested', root / 'dem')

    def test_correction_rules_do_not_confuse_wharfe_with_wharf(self):
        wharfe = codes_for([row('wharfe')])
        self.assertIn('HILL_CUTTINGS_UNRESOLVED', wharfe)
        self.assertNotIn('HARBOUR_RECLAMATION', wharfe)
        wharf = codes_for([row('wharf-1')])
        self.assertIn('HARBOUR_RECLAMATION', wharf)
        self.assertNotIn('HILL_CUTTINGS_UNRESOLVED', wharf)
        severn = codes_for([row('severn', 'railway-crossing', 'current-crossing:severn:centre', ['live-crossing'])])
        self.assertIn('SEVERN_1914_UNVERIFIED', severn)
        self.assertIn('RAIL_CREEK_WORKS', severn)
        star = codes_for([row('star-garter', 'building', 'current-building:star-garter:front')])
        self.assertIn('STAR_GARTER_037', star)
        memorial = codes_for([row('plan-508', 'memorial', 'sourced-memorial:plan-508', ['memorial'])])
        self.assertIn('MEMORIAL_2008', memorial)
        blocks = blocks_for([row('wharfe')], wharfe)
        self.assertIn('3a-2 streets/edge and 3b ground', blocks)
        self.assertIn('step 7 hills', blocks)
        self.assertNotIn('3a-2 slice 4 shore and step 6 harbour', blocks)

    def test_all_python_sources_compile(self):
        for path in sorted(Path(__file__).parent.glob('*.py')):
            compile(path.read_text(), str(path), 'exec')

    def test_sheet_loader_stops_before_cli(self):
        namespace = load_check_sheet_renderer(REPO)
        self.assertTrue(callable(namespace['table']))
        self.assertTrue(callable(namespace['sheet']))


if __name__ == '__main__':
    unittest.main(verbosity=2)
