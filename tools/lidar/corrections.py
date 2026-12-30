import csv, json
from collections import Counter, defaultdict
from lidar_common import OUT_ROOT as ROOT
from correction_rules import codes_for, blocks_for
rows = json.loads((ROOT / 'elevation-join.json').read_text())['rows']

E = {
 'MEMORIAL_2008': {
  'status': 'dated relocation evidence; numeric correction unresolved',
  'dated': 'H-038 (HISTORY.md:35): until 2008 the memorial stood at Thames/Severn/Coquet; then moved about 40 m south and turned. REF-094 (docs/history/streets/thames-itchen-anchor-2026.md:26) fits the modern OSM node at plan (3.0,489.6), 490.1 m from the corner.',
  'searched': 'HISTORY.md H-038/H-158, REF-094, REF-095, entries/H-158 and the memorial tables; REF-095 formerly labelled (0,489.6) as fitted OSM node, but REF-094 gives (3.0,489.6). The waiting REF-095 note/entry now labels (0,489.6) as a constructed comparison and adds the actual node as the 65th place.',
  'settle': 'A 2008 relocation plan with exact old/new coordinates and levels, plus a dated 1914 site photograph/survey solved on ground marks; Gilles’s C-253 ruling holds 508 versus 490.1 m for that evidence and authorises no memorial move.',
  'raw': 'Modern-node DEM height describes the modern node only; it is not evidence for the 1914 memorial site or its ground.'},
 'HARBOUR_RECLAMATION': {
  'status': 'dated later works; spatial and vertical correction unresolved',
  'dated': 'H-118 (HISTORY.md:59): sea walls 1916-17 and 1918-19, western reclamation/wall/path 1922-29. H-116 (HISTORY.md:57): mole lengthened 1928-29 and land reclaimed to the north in 1962. H-115 (HISTORY.md:56): Ramsay Extension 1936-44, landward part raised 1936, rock apron 1930s and tetrapods 1950s. H-073 (HISTORY.md:53): rail access improved 1934-39. H-047 (HISTORY.md:36) says whether land seaward of Tyne was reclaimed is not stated.',
  'searched': 'HISTORY.md H-047/H-073/H-114/H-115/H-116/H-118, changes/C-192, ISSUES.md C-192/U-058, REF-095 cautions and harbour harden records. U-058 records a game promenade 1.45 m high and 0.37 m above street/deck removed as wrong on 19 Dec; that is game history, not a 1914 correction. No site-specific post-1914 levels were found.',
  'settle': 'Dated harbour/engineering plans with reclamation extents, fill levels, wall sections and railway levels, joined to each affected id.',
  'raw': 'Temporary 2021 baseline only inside the dated work areas; never a 1914 shore, quay, mole or rail height without the correction.'},
 'RAIL_CREEK_WORKS': {
  'status': 'dated railway/creek context; numeric correction unresolved',
  'dated': 'H-014 (HISTORY.md:74): lower Thames crossing was at grade in 1911. H-015 (HISTORY.md:75): station footbridge approved 1908 and replaced 1924. H-016 (HISTORY.md:76): low rail bridge beside Thames Street bridge. H-073: rail access improved 1934-39. H-163 expressly says the railway is today\'s track; U-088 accepts a ballast look only and says the 1914 ballast look is not on record.',
  'searched': 'HISTORY.md H-014 to H-017/H-037/H-073, entries/H-163/H-164/U-088 and REF-080 to REF-084; no 1914-vs-2021 track/creek level table was found. Neither the modern alignment nor an accepted ballast look is an altitude acceptance.',
  'settle': '1914 track and creek cross-sections/levels and dated later alteration plans for each crossing, bridge, embankment or cutting.',
  'raw': 'Temporary 2021 baseline only; at-grade historical status does not prove the 2021 height is the 1914 height.'},
 'SEVERN_1914_UNVERIFIED': {
  'status': 'evidence insufficient for both 1914 existence and altitude correction',
  'dated': 'H-017 (HISTORY.md:77): Severn Street level crossing is documented in 1948; its 1914 status is unverified.',
  'searched': 'HISTORY.md H-014 to H-017 and the railway tables; no 1914 Severn crossing record was found in the local corpus.',
  'settle': 'A dated 1914 crossing plan, council/railway record or photograph before implementing either the crossing or its altitude.',
  'raw': 'Do not use the current Severn crossing or its DEM comparison as a 1914 fact.'},
 'CREEK_FLOODS_WORKS': {
  'status': 'historical context; post-1914 correction evidence insufficient',
  'dated': 'H-164 (entries/H-164-creek-station-electricity.md:2): floods in 1902, 1903, 1905 and July 1908; earth banks 3-5 m in the 1870s; timber railway trestle in 1876 and a tall trestle about 1910. H-048 dates the road bridge widening to 1876, before 1914.',
  'searched': 'HISTORY.md H-048/H-016, entries/H-164 and REF-080 to REF-084; no post-1914 creek cross-section or level correction was found.',
  'settle': 'Dated creek cross-sections, council drainage works and photographs solved on fixed marks for each bank/channel row.',
  'raw': 'Temporary 2021 channel/bank baseline only; flood and vegetation history is not a numeric height correction.'},
 'STAR_GARTER_037': {
  'status': 'dated photographic comparison; raising date and extent unresolved',
  'dated': 'STANDARDS.md:45 and entries/H-152-itchen-street-fronts.md:2: the Star and Garter footpath lies 0.37 m higher than in the 1880s. tools/measure/star-garter.json:5 says heights from the old photograph\'s footpath are 0.37 m under today\'s; REF-070 is catalogued 1870s or 1880s and the modern side is Street View July 2025 by link only.',
  'searched': 'STANDARDS.md section 2, HISTORY.md H-044, entries/H-152, REF-067/REF-068/REF-070, tools/measure/star-garter.json and the front records; no network-wide correction or exact raising date was found, so it is unknown whether the raise predates or postdates August 1914.',
  'settle': 'Dated council footpath levels and a 1914 photograph solved with the modern camera on fixed marks; establish the extent before applying any local correction.',
  'raw': 'The 0.37 m lesson applies only to that solved local comparison; it is not a correction factor for other rows.'},
 'HILL_CUTTINGS_UNRESOLVED': {
  'status': 'evidence insufficient for later cuttings, quarries and landform changes',
  'dated': 'REF-095/REF-099 caution that 2021 ground includes later cuttings, quarries, walls, embankments and fill. H-045 (HISTORY.md:48) dates the Cape Wanbrow gun emplacement and magazine to the Second World War, after 1914, but gives no extent or levels. H-058 locates especially near Weston, not the western rise; H-090 dates planting of the Itchen bank to August 1910, before 1914.',
  'searched': 'HISTORY.md Cape Wanbrow/H-045/H-058/H-090/H-119, MOOD.md, harden/, docs/history/ground and plans/town-layout step 7; no quarry/cutting level register or western-rise correction was found.',
  'settle': 'Period survey plans, quarry records and dated road/rail cross-sections for Cape Wanbrow, Wharfe, Wansbeck and the western rise.',
  'raw': 'Large-landform baseline only; no 1914 hill, cutting or quarry height is accepted.'},
 'URBAN_GROUND_UNRESOLVED': {
  'status': 'evidence insufficient for a place-by-place 1914 correction',
  'dated': 'REF-095 and STANDARDS.md require later raised footpaths/cuttings/fill to be taken out; the Star & Garter 0.37 m comparison proves local change is possible. H-162 records an 1894 request for kerb/channel, not confirmation it was laid; H-154 records 4.6-4.9 m footpaths and a 0.43 m veranda plinth; H-128 records Harbour Street\'s sea-side kerb/narrow footpath about 1882; H-039 leaves modern sealing undated; H-049 says no survey plan has been read.',
  'searched': 'HISTORY.md, entries/ (including H-128/H-154/H-162/H-175), changes/, ISSUES.md, APPLICATIONS.md, docs/history/, harden/, MOOD.md, STANDARDS.md, plans and tools/measure/register.json/star-garter.json. No network-wide 1914-to-2021 correction table was found. REF-097/098 are cite-only for measurements by Gilles\'s 30 Dec rule; their separate free-to-copy confirmation for context images does not supply measurements or settle corrections. The kotuia candidate plan is unread; REF-008/009/010 rights remain unresolved.',
  'settle': 'Targeted council levels, dated photographs solved on fixed marks, or period survey cross-sections for each dependent place.',
  'raw': 'Temporary 2021 baseline and comparison only, even where a row falls within its numeric margin; Gilles’s C-253 read-only baseline acceptance does not accept this correction; separate acceptance is required.'},
}

groups = defaultdict(list)
for r in rows:
    groups[(r['kind'], r['id'])].append(r)
register = []
for (kind, ident), rs in sorted(groups.items()):
    codes = codes_for(rs)
    deltas = [r['deltaGameMinusDemRelative'] for r in rs if r['deltaGameMinusDemRelative'] is not None]
    flags = sorted({f for r in rs for f in r['flags']})
    classes = sorted({r['classification'] for r in rs})
    register.append({
        'kind': kind, 'id': ident, 'rows': len(rs), 'layouts': sorted({r['layout'] for r in rs}),
        'points': sorted({r['point'] for r in rs}), 'focus': sorted({f for r in rs for f in r['focus']}),
        'planCoordinates': sorted({tuple(r['plan']) for r in rs}), 'worldCoordinates': sorted({tuple(r['world']) for r in rs}),
        'minDelta': min(deltas) if deltas else None, 'maxDelta': max(deltas) if deltas else None,
        'maxAbsDelta': max((abs(v) for v in deltas), default=None),
        'classifications': classes, 'flags': flags, 'evidenceCodes': codes,
        'evidenceStatus': [E[c]['status'] for c in codes],
        'correctionMetres': None, 'correctionBasis': 'none derived from the local evidence',
        'rawDemUse': [E[c]['raw'] for c in codes], 'settle': [E[c]['settle'] for c in codes],
        'registerStatus': 'unresolved', 'acceptedByGilles': False,
        'blocks': blocks_for(rs, codes),
    })

classification_partition = Counter()
for r in register:
    classes = set(r['classifications'])
    if classes == {'evidence insufficient'}:
        classification_partition['evidence insufficient only'] += 1
    elif classes == {'within baseline margin'}:
        classification_partition['within baseline margin only'] += 1
    elif classes == {'evidence insufficient', 'within baseline margin'}:
        classification_partition['both'] += 1
    else:
        classification_partition['other: ' + ', '.join(sorted(classes))] += 1
summary = {
    'groups': len(register), 'pointLayoutRows': len(rows),
    'corrected': 0, 'accepted': 0, 'unresolved': sum(r['registerStatus'] == 'unresolved' for r in register),
    'byEvidenceCode': dict(Counter(c for r in register for c in r['evidenceCodes'])),
    'classificationPartition': dict(classification_partition),
    'groupsContainingClassification': dict(Counter(c for r in register for c in r['classifications'])),
    'classificationPartitionNote': 'classificationPartition is a mutually exclusive partition of all 229 owner-id groups; groupsContainingClassification is a containment count and overlaps where a group has rows in both classes.',
    'altitudeSpecificAcceptancesFound': 0,
    'readOnlyBaselineAcceptedByGilles': True,
    'readOnlyBaselineDecision': 'C-253, 30 Dec 2026: Gilles accepts REF-104 only as read-only evidence for targeted 2021→1914 research; no physical layout slice is authorised and a town-aware terrain/datum plan must return for approval.',
    'acceptanceScopeNote': 'altitudeSpecificAcceptancesFound, accepted and every group acceptedByGilles refer to altitude corrections/guesses, not Gilles’s separate read-only REF-104 research-baseline acceptance.',
    'coverage': 'Independent read-only document review plus targeted searches of HISTORY.md, entries/, changes/, ISSUES.md, APPLICATIONS.md, docs/history/, harden/, MOOD.md, STANDARDS.md, TOUCHES.md, plans/, handover/ and fitting tools/measure records. This is a local-corpus search, not exhaustive primary research; targeted council, railway, harbour and survey records remain required.',
    'gates': ['No altitude-correction-specific Gilles acceptance or registered altitude guess was found; C-253 accepts only the read-only research baseline.', 'REF-097/REF-098 are cite-only for measurements by Gilles’s 30 Dec 2026 rule; their context-image copying confirmation is separate.', 'REF-008/009/010 harbour-plan rights are unresolved; REF-001 derivative status is unclassified.', 'C-253 keeps all 1,251 tiles local and ignored, never committed; reconcile the 72-study-box versus 1,251-downloaded scope before any reduction or sharing.', 'The kotuia candidate town survey plan is unread.'],
    'note': 'No numeric 2021→1914 correction was derived. Dated evidence identifies where corrections are required; it does not supply levels. Gilles’s C-253 read-only research-baseline acceptance resolves no group; every dependent implementation slice remains blocked pending targeted evidence and separate Gilles acceptance.',
}
(ROOT / 'correction-register.json').write_text(json.dumps({'summary': summary, 'evidence': E, 'groups': register}, indent=1))
fields = ['kind','id','rows','layouts','points','focus','minDelta','maxDelta','maxAbsDelta','classifications','flags','evidenceCodes','evidenceStatus','correctionMetres','correctionBasis','registerStatus','acceptedByGilles','blocks','settle']
with open(ROOT / 'correction-register.csv', 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    for r in register:
        w.writerow({k: (json.dumps(r.get(k), separators=(',', ':')) if isinstance(r.get(k), (list, dict)) else r.get(k)) for k in fields})
with open(ROOT / 'correction-evidence.md', 'w') as f:
    f.write('# 2021→1914 correction evidence register\n\n')
    f.write('Local working evidence for recipe 16 line 7. No numeric correction is inferred. Raw DEM: 2021 NZVD2016, not 1914 fact.\n\n')
    f.write('Summary: ' + json.dumps(summary, sort_keys=True) + '\n\n')
    f.write('## Standing gates and search coverage\n\n- Coverage: ' + summary['coverage'] + '\n')
    for gate in summary['gates']:
        f.write(f'- Gate: {gate}\n')
    f.write('\n')
    for code, e in E.items():
        f.write(f'## {code}\n\n- Status: {e["status"]}\n- Dated evidence: {e["dated"]}\n- Searched: {e["searched"]}\n- Would settle: {e["settle"]}\n- Raw DEM use: {e["raw"]}\n\n')
    f.write('## Owner-id register\n\nFull machine-readable rows: `correction-register.csv` and `correction-register.json`.\n\n')
    f.write('| Kind | Id | Rows | Max abs delta m | Evidence | Flags | Blocks |\n|---|---|---:|---:|---|---|---|\n')
    for r in register:
        f.write(f'| {r["kind"]} | {r["id"]} | {r["rows"]} | {r["maxAbsDelta"]:.6f} | {", ".join(r["evidenceCodes"])} | {", ".join(r["flags"])} | {", ".join(r["blocks"])} |\n' if r['maxAbsDelta'] is not None else f'| {r["kind"]} | {r["id"]} | {r["rows"]} | no data | {", ".join(r["evidenceCodes"])} | {", ".join(r["flags"])} | {", ".join(r["blocks"])} |\n')

print('LINE 7 — 2021→1914 correction register')
print('summary', json.dumps(summary, sort_keys=True))
print('classification partition total', sum(classification_partition.values()), 'of groups', len(register), '(mutually exclusive)')
print('groups containing classification (overlapping containment count)', json.dumps(summary['groupsContainingClassification'], sort_keys=True))
print('outputs', ROOT / 'correction-register.csv', ROOT / 'correction-register.json', ROOT / 'correction-evidence.md')
print('evidence statuses:')
for code, e in E.items(): print(code, '|', e['status'], '|', e['dated'])
print('largest owner-id discrepancies and their correction holds:')
for r in sorted(register, key=lambda r: r['maxAbsDelta'] if r['maxAbsDelta'] is not None else -1, reverse=True)[:20]:
    print(r['kind'], r['id'], 'maxAbsDelta', r['maxAbsDelta'], 'evidence', ','.join(r['evidenceCodes']), 'flags', ','.join(r['flags']), 'blocks', ','.join(r['blocks']))
print('required focus groups:')
for r in register:
    if r['kind'] in ('memorial','railway-crossing') or r['id'] in ('bank-nsw','national-bank','empire-hotel','national-mortgage-store','darling-1','darling-3','lane-emulsion','harbour-board','exchange','dalgety','oamaru-mail','union-company','criterion-store','star-garter'):
        print(r['kind'], r['id'], 'status', r['registerStatus'], 'correctionMetres', r['correctionMetres'], 'evidence', ','.join(r['evidenceCodes']), 'settle', ' | '.join(r['settle']))
print(f"LINE 7 PASS — register complete; corrected {summary['corrected']}, accepted {summary['accepted']}, unresolved {summary['unresolved']}; dependent slices blocked")
