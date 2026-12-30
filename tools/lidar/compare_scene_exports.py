#!/usr/bin/env python3
"""Compare actual scene exports and active drawing tables for recipe 17 line 11.

Exact geometry identity is matched before paths. BEFORE scene meshes have no owner tags:
removed/path-matched records therefore carry explicit review attribution, never a claim of
 direct BEFORE owner matching. Any now geometry/state difference or unowned 1911 record fails.
"""
import argparse
import collections
import json
import math
from pathlib import Path


def load(path):
    return json.loads(Path(path).read_text())


def centre(row):
    return [(row['bounds']['min'][k] + row['bounds']['max'][k]) / 2 for k in range(3)]


def distance(a, b):
    ca, cb = centre(a), centre(b)
    return math.sqrt(sum((ca[k] - cb[k]) ** 2 for k in range(3)))


def owners(row):
    return sorted(set(([row.get('ownerId')] if row.get('ownerId') else []) + (row.get('ownerIds') or [])))


def match_meshes(before, after):
    """One-to-one exact geometry+state, exact geometry, then shared-path matching."""
    remaining_b, remaining_a, pairs = set(range(len(before))), set(range(len(after))), []
    for keys, method in [(('geometrySha256', 'stateSha256'), 'exact-geometry-state'),
                         (('geometrySha256',), 'exact-geometry')]:
        groups = collections.defaultdict(list)
        for j in remaining_a:
            groups[tuple(after[j][k] for k in keys)].append(j)
        for i in sorted(list(remaining_b)):
            candidates = [j for j in groups.get(tuple(before[i][k] for k in keys), []) if j in remaining_a]
            if not candidates:
                continue
            j = min(candidates, key=lambda j: (after[j]['path'] != before[i]['path'], distance(before[i], after[j]), after[j]['path']))
            pairs.append({'beforeIndex': i, 'afterIndex': j, 'match': method})
            remaining_b.remove(i)
            remaining_a.remove(j)
    for i in sorted(list(remaining_b)):
        candidates = [j for j in remaining_a if after[j]['path'] == before[i]['path']]
        if candidates:
            j = min(candidates, key=lambda j: distance(before[i], after[j]))
            pairs.append({'beforeIndex': i, 'afterIndex': j, 'match': 'shared-path-review'})
            remaining_b.remove(i)
            remaining_a.remove(j)
    return pairs, sorted(remaining_b), sorted(remaining_a)


def diff(before, after, path=''):
    """Return shared changes, removals and additions with JSON paths."""
    if type(before) is not type(after):
        return [{'path': path, 'kind': 'shared-type', 'before': before, 'after': after}]
    if isinstance(before, dict):
        rows = []
        for key in sorted(set(before) & set(after)):
            rows += diff(before[key], after[key], f'{path}.{key}' if path else key)
        for key in sorted(set(before) - set(after)):
            rows.append({'path': f'{path}.{key}' if path else key, 'kind': 'removed-field', 'before': before[key], 'after': None})
        for key in sorted(set(after) - set(before)):
            rows.append({'path': f'{path}.{key}' if path else key, 'kind': 'schema-addition', 'before': None, 'after': after[key]})
        return rows
    if isinstance(before, list):
        rows = []
        if len(before) != len(after):
            rows.append({'path': path, 'kind': 'shared-length', 'before': len(before), 'after': len(after)})
        for index, (a, b) in enumerate(zip(before, after)):
            rows += diff(a, b, f'{path}[{index}]')
        return rows
    return [] if before == after else [{'path': path, 'kind': 'shared-value', 'before': before, 'after': after}]


def table_owner(path, after):
    if path.startswith('footpaths['):
        index = path.split('[', 1)[1].split(']', 1)[0]
        return [f'footpath:{index}']
    if 'nowWorldThamesTable.slabs' in path or 'crossingSlabCount' in path:
        return ['thames-crossing:gutter-slabs']
    if 'thamesCutterEnd' in path:
        return ['active-table:ROAD_RIBBON_SPECS:thames', 'thames-cutter:central']
    if 'activeTyneChannelRule' in path:
        return ['ACTIVE_TYNE_CHANNEL_RULE']
    if path == 'drawingRules':
        return ['active-table:ROAD_RIBBON_SPECS:thames', 'thames-crossing:gutter-slabs']
    if 'activeGutterRule' in path or 'derivedThamesGutterSpans' in path:
        return ['active-table:ROAD_RIBBON_SPECS:thames']
    if path.startswith('roads['):
        index = int(path.split('[', 1)[1].split(']', 1)[0])
        roads = after.get('roads', [])
        if index < len(roads):
            return [f"active-table:ROAD_RIBBON_SPECS:{roads[index].get('id', index)}"]
    if 'guessRecords' in path:
        return after.get('drawingRules', {}).get('guessRecords', [])
    return []


def intersects(a, b):
    return all(a['bounds']['min'][k] <= b['bounds']['max'][k] + 1e-6 and
               b['bounds']['min'][k] <= a['bounds']['max'][k] + 1e-6 for k in (0, 2))


def legacy_tyne_span(row, spans):
    if any(m.get('color') != 'f0ede6' for m in row['state']['materials']):
        return None
    mn, mx = row['bounds']['min'], row['bounds']['max']
    if abs(mn[0] + 30.8) > 0.001 or abs(mx[0] + 17.2) > 0.001:
        return None
    for index, (zmin, zmax) in enumerate(spans):
        if abs(mn[2] - zmin) <= 0.001 and abs(mx[2] - zmax) <= 0.001:
            return index
    return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--scene-dir', required=True)
    parser.add_argument('--drawing-before-dir', required=True)
    parser.add_argument('--drawing-after-dir', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--numeric-owner-register')
    args = parser.parse_args()
    scene_dir, out = Path(args.scene_dir), Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    numeric_rows = []
    if args.numeric_owner_register:
        with open(args.numeric_owner_register) as handle:
            for line in handle:
                row = json.loads(line)
                numeric_rows.append((row['world'][0], row['world'][1], row['ownerId']))
    now_drawing = load(Path(args.drawing_after_dir) / 'drawing-after-now.json')
    legacy_tyne_spans = now_drawing['activeTyneChannelRule']['roads'][0]['spans']
    report = {'method': 'exact geometry/state identity before path; BEFORE owner tags absent; path/bounds attributions require review',
              'baselineLabel': 'line-09-pre-10-11', 'afterLabel': 'line-11', 'layouts': {}, 'records': []}
    failures = []
    for layout in ('now', '1911'):
        before_scene = load(scene_dir / f'scene-before-{layout}.json')
        after_scene = load(scene_dir / f'scene-after-{layout}.json')
        layout_report = {'scene': {}, 'drawing': {}}
        for before_root, after_root in zip(before_scene['roots'], after_scene['roots']):
            assert before_root['name'] == after_root['name']
            before, after = before_root['meshes'], after_root['meshes']
            pairs, removed, added = match_meshes(before, after)
            changed = []
            for pair in pairs:
                b, a = before[pair['beforeIndex']], after[pair['afterIndex']]
                if b['geometrySha256'] == a['geometrySha256'] and b['stateSha256'] == a['stateSha256']:
                    continue
                direct = owners(a)
                record = {'recordType': 'scene', 'layout': layout, 'root': before_root['name'],
                          'change': 'changed-mesh', 'match': pair['match'], 'beforeIndex': pair['beforeIndex'], 'afterIndex': pair['afterIndex'],
                          'beforePath': b['path'], 'afterPath': a['path'],
                          'beforeBounds': b['bounds'], 'afterBounds': a['bounds'], 'ownerIds': direct,
                          'geometryChanged': b['geometrySha256'] != a['geometrySha256'],
                          'stateChanged': b['stateSha256'] != a['stateSha256'],
                          'attributionStatus': 'direct-after-owner' if pair['match'].startswith('exact') else 'after-owner-direct; shared-path-review',
                          'reviewRequired': pair['match'] == 'shared-path-review'}
                changed.append(record)
            changed_after = changed + [{'afterIndex': j} for j in added]
            for j in added:
                a = after[j]
                changed.append({'recordType': 'scene', 'layout': layout, 'root': before_root['name'], 'change': 'added-mesh',
                                'match': 'unmatched-after', 'afterPath': a['path'], 'afterBounds': a['bounds'],
                                'ownerIds': owners(a), 'attributionStatus': 'direct-after-owner', 'reviewRequired': False})
            for i in removed:
                b = before[i]
                mn, mx = b['bounds']['min'], b['bounds']['max']
                numeric = sorted(set(owner for x, z, owner in numeric_rows
                                     if mn[0] - 1e-6 <= x <= mx[0] + 1e-6 and mn[2] - 1e-6 <= z <= mx[2] + 1e-6))
                after_bounds = sorted(set(owner for record in changed_after
                                          for owner in owners(after[record['afterIndex']])
                                          if intersects(b, after[record['afterIndex']])))
                tyne_span = legacy_tyne_span(b, legacy_tyne_spans) if layout == '1911' and before_root['name'] == 'street-surfaces' else None
                source = ([f'active-table:ROAD_RIBBON_SPECS:tyne'] if tyne_span is not None else numeric)
                owner_ids = sorted(set(source + after_bounds))
                changed.append({'recordType': 'scene', 'layout': layout, 'root': before_root['name'], 'change': 'removed-mesh',
                                'match': 'unmatched-before', 'beforePath': b['path'], 'beforeBounds': b['bounds'],
                                'ownerIds': owner_ids, 'numericOwnerIds': numeric, 'afterBoundsOwnerIds': after_bounds,
                                'legacyTyneSpanIndex': tyne_span,
                                'attributionStatus': 'exact-legacy-Tyne-bounds-plus-after-bounds-review' if tyne_span is not None else 'BEFORE-bounds-numeric-and-after-bounds-review',
                                'reviewRequired': True})
            root_unowned = [r for r in changed if not r['ownerIds']] if before_root['name'] == 'street-surfaces' else []
            root_report = {'beforeMeshes': len(before), 'afterMeshes': len(after),
                           'exactUnchanged': len(pairs) - len([r for r in changed if r['change'] == 'changed-mesh']),
                           'changedPairs': len([r for r in changed if r['change'] == 'changed-mesh']),
                           'added': len(added), 'removed': len(removed), 'unowned': len(root_unowned),
                           'reviewAttributions': len([r for r in changed if r.get('reviewRequired')])}
            if before_root['name'] == 'terrain':
                root_report['deferredToLine12NumericGroundComparison'] = True
            layout_report['scene'][before_root['name']] = root_report
            if before_root['name'] == 'street-surfaces':
                report['records'] += changed
            if layout == 'now' and (changed or removed or added):
                failures.append(f'now {before_root["name"]}: {len(changed)} changed, {len(added)} added, {len(removed)} removed')
            if root_unowned:
                failures.append(f'{layout} {before_root["name"]}: {len(root_unowned)} unowned changes')
            print(f'SCENE {layout} {before_root["name"]}: exactUnchanged {root_report["exactUnchanged"]}; changedPairs {root_report["changedPairs"]}; added {len(added)}; removed {len(removed)}; unowned {len(root_unowned)}; reviewAttributions {root_report["reviewAttributions"]}')
        before_drawing = load(Path(args.drawing_before_dir) / f'drawing-{layout}.json')
        after_drawing = load(Path(args.drawing_after_dir) / f'drawing-after-{layout}.json')
        differences = diff(before_drawing, after_drawing)
        drawing_records = []
        for difference in differences:
            owner_ids = table_owner(difference['path'], after_drawing)
            kind = difference['kind']
            record = {'recordType': 'drawing-table', 'layout': layout, **difference, 'ownerIds': owner_ids,
                      'changeClass': 'schema-addition' if kind == 'schema-addition' else 'shared-difference',
                      'reviewRequired': kind != 'schema-addition' and layout == '1911'}
            drawing_records.append(record)
            if kind != 'schema-addition' and not owner_ids:
                failures.append(f'{layout} drawing {difference["path"]}: unowned')
            if layout == 'now' and kind != 'schema-addition':
                failures.append(f'now drawing {difference["path"]}: {kind}')
            if layout == '1911' and difference['path'] == 'activeTyneChannelRule':
                for road in difference['after']['roads']:
                    for span_index, span in enumerate(road['spans']):
                        for strip_index, strip in enumerate(road['strips']):
                            drawing_records.append({'recordType': 'drawing-channel-mesh', 'layout': layout,
                                'path': f'activeTyneChannelRule.roads[{road["id"]}].spans[{span_index}].strips[{strip_index}]',
                                'kind': 'schema-addition-with-mesh', 'before': None, 'after': {'span': span, 'strip': strip},
                                'ownerIds': [f'{road["ownerId"]}:channel:{span_index}:{strip_index}'],
                                'changeClass': 'intended-active-drawing-guess', 'guessRecord': after_drawing['activeTyneChannelRule']['guessRecord'],
                                'reviewRequired': True})
        if layout == '1911':
            gutter = after_drawing['activeGutterRule']
            for span in gutter['spans']:
                side_rule = gutter['sides'][span['side']]
                drawing_records.append({'recordType': 'drawing-thames-span', 'layout': layout,
                    'path': f'activeGutterRule.spans[{span["ownerId"]}]', 'kind': 'explicit-mesh-change',
                    'before': 'legacy-unframed-GUTTER_SPANS', 'after': span, 'ownerIds': [span['ownerId']],
                    'changeClass': 'intended-active-drawing-rule', 'guessRecord': side_rule.get('guessRecord'), 'reviewRequired': True})
            drawing_records.append({'recordType': 'drawing-cutter-end', 'layout': layout, 'path': 'drawingRules.thamesCutterEnd',
                'kind': 'explicit-mesh-change', 'before': 'held-now:110.8', 'after': after_drawing['drawingRules']['thamesCutterEnd'],
                'ownerIds': ['thames-cutter:central', 'active-table:ROAD_RIBBON_SPECS:thames'],
                'changeClass': 'intended-active-drawing-guess', 'guessRecord': 'harden/thames-tyne-drawing-1911.json', 'reviewRequired': True})
            slabs = after_drawing['nowWorldThamesTable']['slabs']
            before_count = before_drawing['nowWorldThamesTable']['slabs']['count']
            after_count = after_drawing['drawingRules']['crossingSlabCount']
            for index in range(max(before_count, after_count)):
                if index < before_count and index < after_count:
                    continue
                drawing_records.append({'recordType': 'drawing-slab', 'layout': layout, 'path': f'drawingRules.crossingSlabCount[{index}]',
                    'kind': 'explicit-mesh-change', 'before': {'count': before_count, 'index': index} if index < before_count else None,
                    'after': {'count': after_count, 'index': index} if index < after_count else None,
                    'ownerIds': [f'{slabs["ownerId"]}:{index}'], 'changeClass': 'intended-active-drawing-guess',
                    'guessRecord': 'harden/thames-tyne-drawing-1911.json', 'reviewRequired': True})
            for road in after_drawing['activeTyneChannelRule']['roads']:
                drawing_records.append({'recordType': 'drawing-tyne-ribbon', 'layout': layout, 'path': f'activeTyneChannelRule.roads[{road["id"]}].ribbon',
                    'kind': 'explicit-mesh-change', 'before': 'default-road-branch', 'after': 'thamesTyneMat-active-whole-piece',
                    'ownerIds': [f'{road["ownerId"]}:ribbon'], 'changeClass': 'intended-active-drawing-guess',
                    'guessRecord': after_drawing['activeTyneChannelRule']['guessRecord'], 'reviewRequired': True})
            kerb = after_drawing['nowWorldThamesTable']['kerb']
            kerbside = after_drawing['nowWorldThamesTable']['kerbside']
            fallback = {'surface': 'gravel', 'kerb': 'stone', 'kerbM': 0.2}
            for footpath in after_drawing['footpaths']:
                legacy_side = 'west' if footpath['xMax'] == kerb['west'] else 'east'
                along = footpath['kerbEdge'] == ('east' if legacy_side == 'west' else 'west') and \
                    (footpath['xMax'] if legacy_side == 'west' else footpath['xMin']) == kerb[legacy_side]
                before_side = legacy_side if along else None
                after_side = footpath['thamesSide']
                before_rule = kerbside[before_side] if before_side else fallback
                after_rule = gutter['sides'][after_side] if after_side else fallback
                if before_side == after_side and before_rule == after_rule:
                    continue
                drawing_records.append({'recordType': 'drawing-footpath', 'layout': layout, 'path': f'footpaths[{footpath["index"]}].thamesSide',
                    'kind': 'explicit-mesh-change', 'before': {'side': before_side, 'rule': before_rule},
                    'after': {'side': after_side, 'rule': after_rule}, 'ownerIds': [f'footpath:{footpath["index"]}'],
                    'changeClass': 'intended-active-drawing-classification', 'guessRecord': after_rule.get('guessRecord') if after_side else None,
                    'reviewRequired': True})
        layout_report['drawing'] = {'sharedDifferences': len([d for d in differences if d['kind'] != 'schema-addition']),
                                    'removedFields': len([d for d in differences if d['kind'] == 'removed-field']),
                                    'schemaAdditions': len([d for d in differences if d['kind'] == 'schema-addition']),
                                    'expandedChannelMeshes': len([r for r in drawing_records if r['recordType'] == 'drawing-channel-mesh']),
                                    'expandedThamesSpans': len([r for r in drawing_records if r['recordType'] == 'drawing-thames-span']),
                                    'expandedSlabs': len([r for r in drawing_records if r['recordType'] == 'drawing-slab']),
                                    'expandedTyneRibbons': len([r for r in drawing_records if r['recordType'] == 'drawing-tyne-ribbon']),
                                    'expandedFootpaths': len([r for r in drawing_records if r['recordType'] == 'drawing-footpath']),
                                    'expandedCutterEnds': len([r for r in drawing_records if r['recordType'] == 'drawing-cutter-end']),
                                    'unowned': len([r for r in drawing_records if not r['ownerIds']])}
        report['records'] += drawing_records
        report['layouts'][layout] = layout_report
        print(f'DRAWING {layout}: sharedDifferences {layout_report["drawing"]["sharedDifferences"]}; removedFields {layout_report["drawing"]["removedFields"]}; schemaAdditions {layout_report["drawing"]["schemaAdditions"]}; expandedChannelMeshes {layout_report["drawing"]["expandedChannelMeshes"]}; unowned {layout_report["drawing"]["unowned"]}')
        print(f'DRAWING_EXPLICIT {layout}: thamesSpans {layout_report["drawing"]["expandedThamesSpans"]}; slabs {layout_report["drawing"]["expandedSlabs"]}; tyneRibbons {layout_report["drawing"]["expandedTyneRibbons"]}; footpaths {layout_report["drawing"]["expandedFootpaths"]}; cutterEnds {layout_report["drawing"]["expandedCutterEnds"]}')
    report['failures'] = failures
    report['status'] = 'FAIL' if failures else 'PASS_WITH_REVIEW_ATTRIBUTIONS'
    report['reviewAttributions'] = len([r for r in report['records'] if r.get('reviewRequired')])
    report['unclassified'] = len([r for r in report['records'] if not r.get('ownerIds')])
    (out / 'drawing-register.json').write_text(json.dumps(report, indent=2) + '\n')
    with open(out / 'drawing-changes-1911.jsonl', 'w') as handle:
        for record in report['records']:
            if record['layout'] == '1911':
                handle.write(json.dumps(record, separators=(',', ':')) + '\n')
    with open(out / 'drawing-changes-now.jsonl', 'w') as handle:
        for record in report['records']:
            if record['layout'] == 'now':
                handle.write(json.dumps(record, separators=(',', ':')) + '\n')
    lines = ['# Recipe 17 line 11 drawing-difference register', '',
             f'Status: **{report["status"]}**. This is evidence, not historical acceptance.', '',
             'Baseline scene: **line-09-pre-10-11**; AFTER: **line-11**. BEFORE meshes have no owner tags. Exact geometry/state identity is matched first; shared-path and bounds attributions are explicitly review-required. Joined meshes are whole-mesh evidence, not part-level BEFORE proof.', '']
    for layout in ('now', '1911'):
        lines += [f'## {layout}', '', '```text']
        for root, values in report['layouts'][layout]['scene'].items():
            lines.append(f'{root}: {json.dumps(values, sort_keys=True)}')
        lines.append(f'drawing: {json.dumps(report["layouts"][layout]["drawing"], sort_keys=True)}')
        lines += ['```', '']
    lines += [f'Review-required records: **{report["reviewAttributions"]}**.', f'Unclassified records: **{report["unclassified"]}**.', '']
    for failure in failures:
        lines.append(f'FAIL: {failure}')
    (out / 'drawing-register.md').write_text('\n'.join(lines) + '\n')
    print(f'DRAWING_REGISTER status={report["status"]}; reviewAttributions={report["reviewAttributions"]}; unclassified={report["unclassified"]}; output={out / "drawing-register.md"}')
    print(f'SCENE_COMPARISON_EXIT:{1 if failures else 0}')
    raise SystemExit(1 if failures else 0)


if __name__ == '__main__':
    main()
