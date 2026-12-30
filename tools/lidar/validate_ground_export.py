"""Independently re-read ground-export JSONL and verify counts, keys, hashes and evidence nulls."""
from collections import Counter
import hashlib
import json
import math
import os
from pathlib import Path

from lidar_common import OUT_ROOT, REPO

INPUT = Path(os.environ.get('OAMARU_LIDAR_INPUT', 'sheets/lidar-elevation-baseline'))
if not INPUT.is_absolute():
    INPUT = REPO / INPUT
REQUIRED = {
    'rowType', 'layout', 'key', 'world', 'baseHeight', 'baseSampleHeight',
    'renderedHeight', 'meshHeight', 'surface', 'roadLift', 'roadId', 'gutterDip',
    'gutterSide', 'gutterSpanIndex', 'gutterRuleId', 'gutterTableOwnerId',
    'meshGutterRuleId', 'meshGutterTableOwnerId',
    'footpathLift', 'footpathId', 'potholeDip', 'potholeId', 'railBump',
    'railRuleIds', 'bumpAmplitude', 'rutPull', 'drivable', 'detailed',
    'farGround', 'coverage', 'rule', 'ruleId', 'dem2021Nzvd2016',
    'accepted1914RelativeToCorner', 'demEvidenceStatus',
}


def finite_paths(value, path=''):
    if isinstance(value, float) and not math.isfinite(value):
        yield path
    elif isinstance(value, list):
        for index, item in enumerate(value):
            yield from finite_paths(item, f'{path}[{index}]')
    elif isinstance(value, dict):
        for key, item in value.items():
            yield from finite_paths(item, f'{path}.{key}' if path else key)


def main():
    join_rows = json.loads((INPUT / 'elevation-join.json').read_text())['rows']
    for layout in ('now', '1911'):
        summary = json.loads((OUT_ROOT / f'ground-export-{layout}-summary.json').read_text())
        assert summary['status'] == 'PASS', (layout, summary['status'])
        evidence = {row['key']: row for row in join_rows if row['layout'] == layout}
        total_accepted_null = 0
        for row_type in ('target', 'grid'):
            filename = f'ground-targets-{layout}.jsonl' if row_type == 'target' else f'ground-grid-{layout}.jsonl'
            path = OUT_ROOT / filename
            expected = summary['targets' if row_type == 'target' else 'grid']
            digest = hashlib.sha256()
            keys = set()
            coverage, surfaces, rules = Counter(), Counter(), Counter()
            rows = 0
            null_margins = []
            with path.open('rb') as handle:
                for raw in handle:
                    digest.update(raw)
                    row = json.loads(raw)
                    rows += 1
                    assert row['rowType'] == row_type, (layout, row['key'], row['rowType'])
                    assert row['layout'] == layout, (layout, row['key'])
                    missing = REQUIRED - row.keys()
                    assert not missing, (layout, row['key'], sorted(missing))
                    assert row['accepted1914RelativeToCorner'] is None, (layout, row['key'])
                    total_accepted_null += 1
                    assert not row.get('legacyMismatchFields'), (layout, row['key'], row.get('legacyMismatchFields'))
                    bad = list(finite_paths(row))
                    assert not bad, (layout, row['key'], bad[:5])
                    keys.add(row['key'])
                    coverage[row['coverage']] += 1
                    surfaces[row['surface']] += 1
                    rules[row['rule']] += 1
                    if row_type == 'target':
                        source = evidence[row['key']]
                        assert row['demEvidenceStatus'] == 'existing-target-row-join'
                        assert row['dem2021Nzvd2016'] == source['demHeight'], (layout, row['key'])
                        assert row['demRelativeToCorner'] == source['demRelativeToCorner'], (layout, row['key'])
                        assert row['margin'] == source['margin'], (layout, row['key'], row['margin'], source['margin'])
                        assert row['withinMargin'] == source['withinMargin'], (layout, row['key'])
                        assert row['baselineClassification'] == source['classification']
                        assert row['baselineFlags'] == source['flags']
                        if row['margin'] is None:
                            null_margins.append(row['key'])
                    else:
                        assert row['demEvidenceStatus'] == 'not-sampled-grid', (layout, row['key'])
                        assert row['dem2021Nzvd2016'] is None, (layout, row['key'])
                        assert 'margin' not in row and 'withinMargin' not in row, (layout, row['key'])
            assert rows == expected['rows'] == expected['expectedRows'], (layout, row_type, rows, expected)
            assert len(keys) == rows, (layout, row_type, 'duplicate keys', rows, len(keys))
            assert digest.hexdigest() == expected['sha256'], (layout, row_type, 'sha256')
            assert dict(coverage) == expected['coverage'], (layout, row_type, coverage, expected['coverage'])
            assert dict(surfaces) == expected['surface'], (layout, row_type, 'surface counts')
            assert dict(rules) == expected['rule'], (layout, row_type, 'rule counts')
            if row_type == 'grid':
                width, height = expected['width'], expected['height']
                expected_keys = {f'grid:{ix}:{iz}' for iz in range(height) for ix in range(width)}
                assert keys == expected_keys, (layout, 'grid key set')
            print(
                f'{layout} {row_type}: rows {rows}; unique keys {len(keys)}; bytes {path.stat().st_size}; '
                f'sha256 {digest.hexdigest()} PASS; coverage {dict(coverage)}'
            )
            if row_type == 'target':
                assert len(null_margins) == expected['nullMarginRows'] == 4, (layout, null_margins)
                print(f'{layout} null margins preserved: {len(null_margins)}; keys {sorted(null_margins)}')
        assert total_accepted_null == summary['accepted1914NullRows'] == summary['totalRows']
        assert summary['nonFiniteCount'] == summary['missingFieldCount'] == 0
        assert summary['legacyMismatchFieldCount'] == summary['legacyMismatchRowCount'] == 0
        print(
            f'VALIDATE GROUND EXPORT PASS — layout {layout}; accepted-1914 null rows {total_accepted_null}; '
            f"corner {summary['corner']}"
        )


if __name__ == '__main__':
    main()
