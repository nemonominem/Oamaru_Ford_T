"""Build the recipe-17 line-8 BEFORE difference register; implement no fix."""
from collections import Counter
from itertools import zip_longest
import json
from pathlib import Path

from lidar_common import OUT_ROOT, REPO

NUMERIC_FIELDS = [
    'baseHeight', 'baseSampleHeight', 'fullHeight', 'renderedHeight', 'meshHeight',
    'roadLift', 'roadAtLift', 'gutterDip', 'gutterDipAtReach0', 'meshGutterDip',
    'footpathLift', 'potholeDip', 'potholeBumpBoost', 'potholeRutBias',
    'harbourRailBump', 'railwayBump', 'railBump', 'bumpAmplitude', 'rutPull',
    'baseSampleBumpAmplitude', 'baseSampleRutPull',
]
OTHER_FIELDS = [
    'surface', 'baseSampleSurface', 'rule', 'ruleId', 'ruleIds',
    'baseSampleRule', 'baseSampleRuleId', 'baseSampleRuleIds',
    'renderedRule', 'renderedRuleId', 'renderedRuleIds', 'meshRuleId',
    'roadId', 'roadAtId', 'gutterSide', 'gutterSpanIndex', 'gutterRuleId',
    'meshGutterRuleId', 'gutterTableOwnerId', 'meshGutterTableOwnerId',
    'footpathId', 'footpathIndex', 'footpathKerbEdge',
    'footpathFramed', 'potholeId', 'railRuleIds', 'coverage',
    'insideWorldEdge', 'insideGroundMesh', 'drivable', 'detailed', 'farGround',
]
FIELDS = NUMERIC_FIELDS + OTHER_FIELDS
HEIGHT_EFFECT_FIELDS = ['baseSampleHeight', 'fullHeight', 'renderedHeight', 'meshHeight', 'roadLift', 'gutterDip', 'meshGutterDip', 'footpathLift']


def is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def read_jsonl(path):
    with path.open() as handle:
        for line in handle:
            yield json.loads(line)


def hybrid_ids(row):
    values = []
    for field in ('ruleIds', 'baseSampleRuleIds'):
        values.extend(row.get(field) or [])
    for field in ('gutterRuleId', 'meshGutterRuleId'):
        if row.get(field):
            values.append(row[field])
    return sorted({value for value in values if value.startswith(('hardcoded:', 'now-table:')) or value.startswith('thames-gutter:')})


def active_ids(row):
    values = []
    for field in ('ruleIds', 'baseSampleRuleIds'):
        values.extend(row.get(field) or [])
    for field in ('roadAtId', 'roadId'):
        if row.get(field):
            values.append(f"road:{row[field]}")
    return sorted({value for value in values if value.startswith('active-table:') or value.startswith('road:')})


def main():
    drawing = {layout: json.loads((OUT_ROOT / f'drawing-{layout}.json').read_text()) for layout in ('now', '1911')}
    groups = {}
    field_counts = Counter()
    grid_field_counts = Counter()
    target_field_counts = Counter()
    layout_field_counts = Counter()
    classification_counts = Counter()
    rule_counts = Counter()
    owner_counts = Counter()
    grid_compared = 0
    grid_different = 0
    target_shared = 0
    target_shared_different = 0
    target_only = Counter()

    def group_for(now, other, classification, layout_only=None):
        if layout_only is None:
            key = (
                classification,
                now.get('rule'), other.get('rule'), now.get('ruleId'), other.get('ruleId'),
                now.get('renderedRule'), other.get('renderedRule'),
                now.get('renderedRuleId'), other.get('renderedRuleId'),
            )
            owner_id = f"{other.get('ruleId')} / {other.get('renderedRuleId')}"
            now_rule, rule_1911 = now.get('rule'), other.get('rule')
            now_rule_id, rule_id_1911 = now.get('ruleId'), other.get('ruleId')
            now_rendered, rendered_1911 = now.get('renderedRule'), other.get('renderedRule')
            now_rendered_id, rendered_id_1911 = now.get('renderedRuleId'), other.get('renderedRuleId')
            removed = hybrid_ids(now)
            active = active_ids(other)
            retained = sorted({value for value in [other.get('gutterRuleId'), other.get('meshGutterRuleId')] if value})
        else:
            present = now
            key = (
                'layout-only', layout_only, classification,
                present.get('rule'), present.get('ruleId'),
                present.get('renderedRule'), present.get('renderedRuleId'),
            )
            owner_id = f"layout-only {layout_only}: {present.get('ruleId')} / {present.get('renderedRuleId')}"
            now_rule = present.get('rule') if layout_only == 'now' else None
            rule_1911 = present.get('rule') if layout_only == '1911' else None
            now_rule_id = present.get('ruleId') if layout_only == 'now' else None
            rule_id_1911 = present.get('ruleId') if layout_only == '1911' else None
            now_rendered = present.get('renderedRule') if layout_only == 'now' else None
            rendered_1911 = present.get('renderedRule') if layout_only == '1911' else None
            now_rendered_id = present.get('renderedRuleId') if layout_only == 'now' else None
            rendered_id_1911 = present.get('renderedRuleId') if layout_only == '1911' else None
            removed = hybrid_ids(present) if layout_only == 'now' else []
            active = active_ids(present) if layout_only == '1911' else []
            retained = sorted({value for value in [present.get('gutterRuleId'), present.get('meshGutterRuleId')] if value}) if layout_only == '1911' else []
        if key not in groups:
            groups[key] = {
                'id': f'G{len(groups) + 1:04d}',
                'classification': classification,
                'implementationStatus': 'review required — not built' if classification == 'confirmed hybrid classification' else 'open guess — not built',
                'nowRule': now_rule, 'rule1911': rule_1911,
                'nowRuleId': now_rule_id, 'ruleId1911': rule_id_1911,
                'nowRenderedRule': now_rendered, 'renderedRule1911': rendered_1911,
                'nowRenderedRuleId': now_rendered_id, 'renderedRuleId1911': rendered_id_1911,
                'ownerId': owner_id,
                'removedNowRuleIds': removed,
                'active1911RuleIds': active,
                'retainedNowWorldIds': retained,
                'fields': set(),
                'numericEffects': {},
                'gridKeys': [],
                'targetKeys': [],
                'targetGeometry': [],
                'rowEvidence': [],
                'targetLayoutOnly': [],
                'geometryExamples': [],
            }
        return groups[key]

    def record(now, other, grid_key=None, target_key=None):
        nonlocal grid_different, target_shared_different
        different = [field for field in FIELDS if now.get(field) != other.get(field)]
        if not different:
            return
        now_hybrid = bool(hybrid_ids(now))
        active_change = any(now.get(field) != other.get(field) for field in ('ruleId', 'roadAtId', 'renderedRuleId', 'footpathId'))
        classification = 'confirmed hybrid classification' if now_hybrid or active_change else 'evidence-insufficient hold'
        group = group_for(now, other, classification)
        group['fields'].update(different)
        field_counts.update(different)
        if grid_key is not None:
            grid_field_counts.update(different)
        if target_key is not None:
            target_field_counts.update(different)
        classification_counts[classification] += 1
        rule_counts[f"{now.get('rule')} -> {other.get('rule')}"] += 1
        owner_counts[group['ownerId']] += 1
        group['rowEvidence'].append({
            'rowType': 'grid' if grid_key is not None else 'target',
            'key': grid_key if grid_key is not None else target_key,
            'ownerId': group['ownerId'],
            'fields': different,
            'nowWorld': now.get('world'), 'world1911': other.get('world'),
            'nowPlan': now.get('plan'), 'plan1911': other.get('plan'),
            'now': {field: now.get(field) for field in different},
            '1911': {field: other.get(field) for field in different},
        })
        same_geometry = now.get('world') == other.get('world') and now.get('plan') == other.get('plan')
        same_place = grid_key is not None or same_geometry
        for field in different:
            if field not in NUMERIC_FIELDS or grid_key is None:
                continue
            a, b = now.get(field), other.get(field)
            if not is_number(a) or not is_number(b):
                continue
            effect = group['numericEffects'].setdefault(field, {
                'minDelta1911MinusNow': b - a, 'maxDelta1911MinusNow': b - a,
                'minNow': a, 'maxNow': a, 'min1911': b, 'max1911': b,
            })
            delta = b - a
            effect['minDelta1911MinusNow'] = min(effect['minDelta1911MinusNow'], delta)
            effect['maxDelta1911MinusNow'] = max(effect['maxDelta1911MinusNow'], delta)
            effect['minNow'] = min(effect['minNow'], a)
            effect['maxNow'] = max(effect['maxNow'], a)
            effect['min1911'] = min(effect['min1911'], b)
            effect['max1911'] = max(effect['max1911'], b)
        if grid_key is not None:
            grid_different += 1
            group['gridKeys'].append(grid_key)
        if target_key is not None:
            target_shared_different += 1
            group['targetKeys'].append(target_key)
            group['targetGeometry'].append({
                'key': target_key, 'fields': different, 'samePlace': same_place,
                'nowWorld': now.get('world'), 'world1911': other.get('world'),
                'nowPlan': now.get('plan'), 'plan1911': other.get('plan'),
            })
        if len(group['geometryExamples']) < 5:
            group['geometryExamples'].append({
                'gridKey': grid_key, 'targetKey': target_key,
                'nowWorld': now.get('world'), 'world1911': other.get('world'),
                'nowPlan': now.get('plan'), 'plan1911': other.get('plan'),
            })

    now_grid = read_jsonl(OUT_ROOT / 'ground-grid-now.jsonl')
    other_grid = read_jsonl(OUT_ROOT / 'ground-grid-1911.jsonl')
    for now, other in zip_longest(now_grid, other_grid):
        assert now is not None and other is not None, 'grid row count differs'
        assert now['key'] == other['key'] and now['world'] == other['world'], (now['key'], other['key'])
        grid_compared += 1
        record(now, other, grid_key=now['key'])

    targets = {}
    for layout in ('now', '1911'):
        targets[layout] = {row['key']: row for row in read_jsonl(OUT_ROOT / f'ground-targets-{layout}.jsonl')}
    shared_keys = sorted(targets['now'].keys() & targets['1911'].keys())
    for key in shared_keys:
        target_shared += 1
        record(targets['now'][key], targets['1911'][key], target_key=key)
    for layout, other_layout in (('now', '1911'), ('1911', 'now')):
        for key in sorted(targets[layout].keys() - targets[other_layout].keys()):
            target_only[layout] += 1
            row = targets[layout][key]
            other = targets[other_layout].get(key, {})
            classification = 'confirmed hybrid classification' if row.get('kind') in ('road', 'footpath', 'street') else 'evidence-insufficient hold'
            group = group_for(row, other, classification, layout_only=layout)
            group['fields'].add('layout-membership')
            group['targetLayoutOnly'].append({
                'key': key, 'presentIn': layout, 'missingIn': other_layout,
                'kind': row.get('kind'), 'id': row.get('id'), 'point': row.get('point'),
                'world': row.get('world'), 'plan': row.get('plan'),
                'rule': row.get('rule'), 'ruleId': row.get('ruleId'),
                'renderedRule': row.get('renderedRule'), 'renderedRuleId': row.get('renderedRuleId'),
                'surface': row.get('surface'), 'baseSampleHeight': row.get('baseSampleHeight'),
                'fullHeight': row.get('fullHeight'), 'renderedHeight': row.get('renderedHeight'),
                'meshHeight': row.get('meshHeight'), 'roadId': row.get('roadId'),
                'gutterRuleId': row.get('gutterRuleId'), 'footpathId': row.get('footpathId'),
            })
            evidence_fields = ['rule', 'ruleId', 'renderedRule', 'renderedRuleId', 'surface', 'baseSampleHeight', 'fullHeight', 'renderedHeight', 'meshHeight', 'roadId', 'gutterRuleId', 'footpathId']
            group['rowEvidence'].append({
                'rowType': 'layout-only', 'key': key, 'ownerId': group['ownerId'],
                'presentIn': layout, 'missingIn': other_layout, 'fields': ['layout-membership'],
                'nowWorld': row.get('world') if layout == 'now' else None,
                'world1911': row.get('world') if layout == '1911' else None,
                'nowPlan': row.get('plan') if layout == 'now' else None,
                'plan1911': row.get('plan') if layout == '1911' else None,
                'now': {field: row.get(field) for field in evidence_fields} if layout == 'now' else None,
                '1911': {field: row.get(field) for field in evidence_fields} if layout == '1911' else None,
            })
            field_counts['layout-membership'] += 1
            layout_field_counts['layout-membership'] += 1
            classification_counts[classification] += 1
            rule_counts[f"{row.get('rule')} -> layout-only {layout}"] += 1
            owner_counts[group['ownerId']] += 1

    def source_witness(ident, rule, file, snippets, classification, status, inputs, open_values):
        path = REPO / file
        text = path.read_text()
        lines = text.splitlines()
        witnesses = []
        for snippet in snippets:
            found = [index + 1 for index, line in enumerate(lines) if snippet in line]
            assert found, (file, snippet)
            witnesses.append({'line': found[0], 'snippet': snippet})
        return {
            'id': ident, 'rule': rule, 'file': file, 'sourceWitnesses': witnesses,
            'classification': classification, 'implementationStatus': status,
            'existingInputs': inputs, 'openValuesNotBuilt': open_values,
        }

    thames_road = next(row for row in drawing['1911']['roads'] if row['id'] == 'thames')
    framed_walks = [row for row in drawing['1911']['footpaths'] if row.get('frame')]
    tyne_roads = [row for row in drawing['1911']['roads'] if row['id'].startswith('tyne')]
    active_geometry = {
        'thamesRoad1911': thames_road,
        'framedThamesFootpaths1911': framed_walks,
        'tyneRoads1911': tyne_roads,
        'nowWorldThamesTable': drawing['now']['nowWorldThamesTable'],
    }
    witnesses = [
        source_witness(
            'thames-road-cutter', 'Thames road cutter and gutter-limited side strips', 'src/sim/oamaruWorld.ts',
            ['const zEnd = 110.8;', 'const ends = [spec.zMin, ...GUTTER_SPANS.flat(), zEnd];', "const [west, east] = (['west', 'east'] as const).map((side) => behindKerb(side, -(THAMES_KERBSIDE[side].gutterM ?? 0)));"],
            'confirmed hybrid classification', 'open guess — not built',
            active_geometry,
            ['1911 southern cutter end', 'gutter-limited strip extents and end pairing in the active frame'],
        ),
        source_witness(
            'thames-gutter-channel', 'Thames gutter channel mesh', 'src/sim/oamaruWorld.ts',
            ['for (const [zA, zB] of GUTTER_SPANS) {', 'const [atKerb, foot, lip] = [THAMES_KERB[side], THAMES_KERB[side] + out * (gutterM - 0.04), THAMES_KERB[side] + out * gutterM];', 'const top = (z: number) => getTerrainHeightAndSurface(atKerb, z, true, true).height + 0.161 - edgeM;'],
            'confirmed hybrid classification', 'open guess — not built',
            active_geometry,
            ['1911 gutter existence and side', 'gutterM / gutterDeepM / edgeM', 'every span end and kerb-face geometry'],
        ),
        source_witness(
            'gutter-slabs', 'Gutter crossing slabs', 'src/sim/oamaruWorld.ts',
            ['const over = THAMES_KERBSIDE[side].gutterM! + THAMES_KERBSIDE[side].kerbM + 0.04;', 'const ground = getTerrainHeightAndSurface(behindKerb(side, -0.2), at, true, true).height;'],
            'evidence-insufficient hold', 'open guess — not built',
            {'table': 'src/sim/thamesStreet.ts', 'GUTTER_SLABS': drawing['now']['nowWorldThamesTable']['slabs'], 'crossing': drawing['now']['nowWorldThamesTable']['crossing'], 'sourceLimit': 'thamesStreet.ts says no source shows the crossing before the 1920s'},
            ['1911 crossing and slab existence', 'location, count, dimensions and levels'],
        ),
        source_witness(
            'gutter-slabs-source-limit', 'Gutter slab table and explicit evidence limit', 'src/sim/thamesStreet.ts',
            ['No source shows it before the 1920s.', "export const GUTTER_SLABS = { side: 'east', z: THAMES_CROSSING.z, each: 1.15, joint: 0.06, count: 2 } as const;"],
            'evidence-insufficient hold', 'open guess — not built',
            {'crossingComment': 'The source explicitly limits the crossing evidence; no 1911 slab fact is inferred.'},
            ['1911 crossing and slab existence, location, count, dimensions and levels'],
        ),
        source_witness(
            'tyne-kerb-channels', 'Tyne kerb channels', 'src/sim/oamaruWorld.ts',
            ['const tyneGutterSpans: readonly [number, number][] = [', 'addKerbGutterStrip(-30.8, -30.26, zA, zB, 0.034, false);', 'addKerbGutterStrip(-17.74, -17.2, zA, zB, 0.034, true);'],
            'evidence-insufficient hold', 'open guess — not built',
            {'activeTyneRoads1911': tyne_roads, 'currentHardcodedSpans': [[-95, -75.2], [-60.8, -11.8], [11.8, 109.5]], 'currentHardcodedXLifts': [[-30.8, -30.26, 0.034], [-17.74, -17.2, 0.034]]},
            ['1911 channel existence', 'x offsets, spans, lift and relation to the true Tyne footpaths'],
        ),
        source_witness(
            'footpath-side-kerbside', 'Footpath side and kerbside classification', 'src/sim/oamaruWorld.ts',
            ["const side = fp.xMax === THAMES_KERB.west ? 'west' : 'east';", "const alongThames = fp.kerbEdge === (side === 'west' ? 'east' : 'west') && (side === 'west' ? fp.xMax : fp.xMin) === THAMES_KERB[side];"],
            'confirmed hybrid classification', 'code-only candidate for review; no kerbside value built',
            {'framedFootpathCount1911': len(framed_walks), 'examples': framed_walks[:3]},
            ['material and gutter parameters remain held under the gutter/drawing decisions'],
        ),
        source_witness(
            'gutter-height-callers', 'Both gutter-height callers and mesh-only drop', 'src/sim/terrain.ts',
            ['return baseSample.height + roadLift - gutterDip(x, z);'],
            'confirmed hybrid classification', 'reach semantics preserved; span/parameters not built',
            {'renderedReachM': 0, 'meshReachM': drawing['now']['meshRule']['gutterReachM'], 'meshOnlyDropM': 0.1, 'meshSource': 'src/sim/oamaruWorld.ts finalY'},
            ['no change to reach 0 / mesh reach 2 / mesh-only -0.1 m; gutter spans and parameters remain held'],
        ),
        source_witness(
            'mesh-gutter-caller', 'Detailed-mesh gutter caller and separate mesh-only drop', 'src/sim/oamaruWorld.ts',
            ['const dip = gutterDip(vx, vz, GROUND_MESH_STEP_M);', 'const finalY = vx > 107 ? -1.8 : dip > 0 ? height - dip - 0.1 : height;'],
            'confirmed hybrid classification', 'reach semantics preserved; span/parameters not built',
            {'meshReachM': drawing['now']['meshRule']['gutterReachM'], 'meshOnlyDropM': 0.1, 'waterFallbackM': -1.8},
            ['no change to mesh reach 2 or mesh-only -0.1 m; gutter spans and parameters remain held', 'water fallback is seen, not changed'],
        ),
        source_witness(
            'harbour-street-classification', 'Harbour Street now-table classification', 'src/sim/terrain.ts',
            ['const onHarbourStreet = HARBOUR_STREET_GROUND.some((r) => groundHas(r, x, z, EPS));'],
            'confirmed hybrid classification', 'active-table candidate for review; physical layout held',
            {'replacedRows': 'src/sim/town1911.ts SOUTH_REPLACED', 'activeRoads1911': [row['id'] for row in drawing['1911']['roads']]},
            ['no new dimension proposed; physical street/building corrections remain separate'],
        ),
        source_witness(
            'water-fallback-seen', 'Pre-existing water fallback difference', 'src/sim/terrain.ts',
            ['height: -1.35,', 'export const HARBOUR_WATER_SURFACE_Y = -1.3;'],
            'evidence-insufficient hold', 'seen on the way — not changed; outside T0',
            {'meshFallback': 'src/sim/oamaruWorld.ts uses -1.8 for vx > 107'},
            ['no water or landform edit is authorised or made'],
        ),
        source_witness(
            'footpath-lift-constant', 'Repeated existing footpath lift constant', 'src/sim/terrain.ts',
            ['height: baseHeight + 0.055 + 0.144,', 'return baseSample.height + 0.144;'],
            'confirmed hybrid classification', 'existing value only; optional shared-constant refactor requires now equality',
            {'otherReaders': 'src/sim/render/streetGround.ts top and skirt use the same existing 0.144 m'},
            ['no new lift value proposed'],
        ),
        source_witness(
            'footpath-lift-street-ground-readers', 'Street-ground readers of the existing footpath lift', 'src/sim/render/streetGround.ts',
            ['const h = height(wx, wz) + 0.144;', 'const topY = height(wx, wz) + 0.144;'],
            'confirmed hybrid classification', 'existing value only; optional shared-constant refactor requires now equality',
            {'valueM': 0.144, 'relationship': 'Same existing constant as terrain.ts; no new value proposed.'},
            ['no new lift value proposed'],
        ),
    ]

    decisions = [
        {
            'id': 'D1-numeric-classification',
            'question': 'May the reviewed refactor classify 1911 only from the existing active road/footpath rows, with every changed sample owned and now-town zero-difference proof?',
            'existingInputs': 'Active rows exported in drawing-1911.json; no new dimension is proposed for this item.',
            'openValuesNotBuilt': ['Every 1911 height/surface/look change still needs its own before/after report, independent review and Gilles acceptance.'],
            'recommendation': 'Allow only as a reviewed code refactor; hold physical layout and altitude corrections.',
        },
        {
            'id': 'D2-gutter',
            'question': 'Is there evidence or explicit beta-guess acceptance for 1911 gutter existence, side, parameters and every span end?',
            'existingInputs': 'The now-world THAMES_KERBSIDE/GUTTER_SPANS table and the active 1911 footpath rows are exported; H-162 records a request, not confirmation of construction, and REF-059 is about the 1920s.',
            'openValuesNotBuilt': ['gutterM / gutterDeepM / edgeM', 'all span ends', 'west-side null meaning', 'rendered and mesh application in 1911'],
            'recommendation': 'Hold until evidence or a specific accepted guess exists; do not derive silent replacements.',
        },
        {
            'id': 'D3-drawing',
            'question': 'May the Thames cutter/channel/slabs and Tyne channels be redrawn from active 1911 frames?',
            'existingInputs': 'Source-checked current constants and active 1911 road/footpath geometry are in differences.json.',
            'openValuesNotBuilt': ['cutter ends', 'channel geometry', 'slab existence/location/sizes', 'Tyne channel x offsets/spans/lift'],
            'recommendation': 'Hold pending item-specific evidence and acceptance.',
        },
        {
            'id': 'D4-footpath-side',
            'question': 'May float-equality footpath side lookup become kerbEdge/frame lookup while material and gutter parameters stay held?',
            'existingInputs': 'Active footpath kerbEdge/frame rows; this is a deterministic code-structure candidate, not a new dimension.',
            'openValuesNotBuilt': ['No kerbside material or gutter value is authorised by this item.'],
            'recommendation': 'Consider only with D1 and a now-town zero-pixel proof; otherwise hold with D3.',
        },
    ]

    for group in groups.values():
        group['fields'] = sorted(group['fields'])
    ordered_groups = sorted(groups.values(), key=lambda group: (len(group['gridKeys']) + len(group['targetKeys']) + len(group['targetLayoutOnly']), group['id']), reverse=True)
    group_classification_counts = Counter(group['classification'] for group in groups.values())
    group_rule_counts = Counter(
        f"layout-only {group['targetLayoutOnly'][0]['presentIn']}: {group['nowRule'] or group['rule1911']}"
        if group['targetLayoutOnly'] and not group['gridKeys'] and not group['targetKeys']
        else f"{group['nowRule']} -> {group['rule1911']}"
        for group in groups.values()
    )
    group_owner_counts = Counter(group['ownerId'] for group in groups.values())
    row_evidence_counts = Counter(row['rowType'] for group in groups.values() for row in group['rowEvidence'])
    summary = {
        'line8Status': 'STOP — Gilles decisions required before line 9; no fix built',
        'gridComparedRows': grid_compared,
        'gridDifferenceRows': grid_different,
        'targetSharedComparedRows': target_shared,
        'targetSharedDifferenceRows': target_shared_different,
        'targetOnlyNowRows': target_only['now'],
        'targetOnly1911Rows': target_only['1911'],
        'groups': len(groups),
        'rowEvidenceCounts': dict(row_evidence_counts),
        'rowEvidenceTotal': sum(row_evidence_counts.values()),
        'groupsByClassification': dict(group_classification_counts),
        'groupsByRule': dict(group_rule_counts.most_common()),
        'groupsByOwner': dict(group_owner_counts.most_common()),
        'rowRecordingsByClassification': dict(classification_counts),
        'rowRecordingsByRule': dict(rule_counts.most_common()),
        'rowRecordingsByOwner': dict(owner_counts.most_common()),
        'rowRecordingsByField': dict(field_counts.most_common()),
        'gridRowsByField': dict(grid_field_counts.most_common()),
        'targetSharedRowsByField': dict(target_field_counts.most_common()),
        'layoutOnlyRowsByField': dict(layout_field_counts.most_common()),
        'numericEffectScope': 'identical grid vertices only; shared-target geometry changes are recorded separately and are not same-place corrections',
        'acceptedDepartureGroups': 0,
        'acceptedDepartureNote': 'No difference was relabelled as an accepted departure without an existing record.',
    }
    result = {
        'method': 'BEFORE now/1911 comparison at identical grid vertices and shared target keys; layout-only targets retained. Every differing row has compact before/after evidence in groups[].rowEvidence with its owner id, geometry, changed height/surface fields and classification through its group. Confirmed hybrid describes code structure only, never historical acceptance or permission to build. Numeric effects aggregate identical grid vertices only; targetGeometry records shared-target world/plan changes separately.',
        'summary': summary,
        'decisionsRequired': decisions,
        'drawingWitnesses': witnesses,
        'groups': ordered_groups,
    }
    (OUT_ROOT / 'differences.json').write_text(json.dumps(result, separators=(',', ':')))

    lines = [
        '# Recipe 17 line 8 — BEFORE difference register',
        '',
        '**STOP before line 9 for Gilles decisions D1–D4. No fix or new 1911 value is built.**',
        '',
        'Confirmed hybrid classification is a code-structure finding only. It is not historical acceptance, an altitude correction or permission to ship. No difference was relabelled as an accepted departure without a record.',
        '',
        '## Numeric comparison summary',
        '',
        '```text',
        json.dumps(summary, indent=2, sort_keys=True),
        '```',
        '',
        '## Decisions required before line 9',
        '',
    ]
    for decision in decisions:
        lines.extend([
            f"### {decision['id']}",
            '',
            decision['question'],
            '',
            f"- Existing inputs: {decision['existingInputs']}",
            f"- Open values not built: {decision['openValuesNotBuilt']}",
            f"- Recommendation: {decision['recommendation']}",
            '',
        ])
    lines.extend(['## Drawing and caller witnesses', ''])
    for witness in witnesses:
        lines.extend([
            f"### {witness['id']} — {witness['rule']}",
            '',
            f"- Classification: {witness['classification']}",
            f"- Status: {witness['implementationStatus']}",
            f"- Source: `{witness['file']}`",
            *[f"- Line {item['line']}: `{item['snippet']}`" for item in witness['sourceWitnesses']],
            f"- Existing inputs: {json.dumps(witness['existingInputs'], sort_keys=True)}",
            f"- Open values not built: {witness['openValuesNotBuilt']}",
            '',
        ])
    lines.extend([
        '## Largest difference groups',
        '',
        'Every differing grid/target/layout-only row is retained with compact before/after evidence in `differences.json` under `groups[].rowEvidence`; this table shows the largest groups and first example keys only.',
        '',
        '| Group | Class | Now → 1911 rule / owner | Grid | Target | Layout-only | Fields | Example keys |',
        '|---|---|---|---:|---:|---:|---|---|',
    ])
    for group in ordered_groups[:40]:
        examples = (group['gridKeys'] + group['targetKeys'])[:5] + [row['key'] for row in group['targetLayoutOnly'][:2]]
        lines.append(
            f"| {group['id']} | {group['classification']} | {group['nowRule']} / {group['nowRuleId']} → {group['rule1911']} / {group['ruleId1911']} / {group['ownerId']} | "
            f"{len(group['gridKeys'])} | {len(group['targetKeys'])} | {len(group['targetLayoutOnly'])} | {', '.join(group['fields'])} | {', '.join(examples)} |"
        )
    lines.extend([
        '',
        '## Height effects',
        '',
        'Full per-field min/max deltas and every key are in `differences.json`. `numericEffects` aggregate identical grid vertices only. Shared-target rows with different world/plan geometry are recorded in `targetGeometry`; their deltas are not same-place corrections. Negative delta means 1911 is lower than now at the same grid vertex, never an accepted 1914 correction.',
        '',
    ])
    for group in ordered_groups[:20]:
        effects = {field: group['numericEffects'][field] for field in HEIGHT_EFFECT_FIELDS if field in group['numericEffects']}
        lines.append(f"- {group['id']} {group['ownerId']}: {json.dumps(effects, sort_keys=True)}")
    lines.extend([
        '',
        '## Register outcome',
        '',
        'LINE 8 REGISTER COMPLETE — STOP for Gilles decisions D1–D4 before line 9; no fix built.',
        '',
    ])
    (OUT_ROOT / 'differences.md').write_text('\n'.join(lines))
    print(json.dumps(summary, indent=2, sort_keys=True))
    print('decisions required:', ', '.join(decision['id'] for decision in decisions))
    print('outputs:', OUT_ROOT / 'differences.md', OUT_ROOT / 'differences.json')
    print('LINE 8 REGISTER COMPLETE — STOP for Gilles decisions D1–D4 before line 9; no fix built')


if __name__ == '__main__':
    main()
