"""Side-effect-free owner-id evidence rules, separated for DEM-free regression tests."""


def codes_for(group_rows):
    kinds = {r['kind'] for r in group_rows}
    ids = {r['id'] for r in group_rows}
    keys = {r['key'] for r in group_rows}
    focus = {f for r in group_rows for f in r['focus']}
    flags = {f for r in group_rows for f in r['flags']}
    codes = []
    if ('memorial' in kinds) or any('memorial' in ident for ident in ids):
        codes.append('MEMORIAL_2008')
    if (any('current-crossing:severn' in key for key in keys)
            or ('severn' in ids and 'railway-crossing' in kinds)):
        codes.append('SEVERN_1914_UNVERIFIED')
    if ('railway' in kinds or 'railway-crossing' in kinds or 'railway' in focus
            or 'live-crossing' in focus or 'planned-crossing' in focus):
        codes.append('RAIL_CREEK_WORKS')
    if ('creek' in kinds) or any(ident.startswith('creek') for ident in ids):
        codes.append('CREEK_FLOODS_WORKS')
    if (any('star-garter' in ident for ident in ids)
            or any('star-garter' in key for key in keys)):
        codes.append('STAR_GARTER_037')
    if (flags.intersection({'water', 'wharf-deck'})
            or any(ident.startswith(('quay', 'harbour', 'mole', 'wharf-')) or ident == 'wharf'
                   for ident in ids)
            or any(r['kind'] == 'frontage' and r['extra'].get('row') == 'harbour-sea'
                   for r in group_rows)):
        codes.append('HARBOUR_RECLAMATION')
    if (any(ident.startswith(('wharfe', 'wansbeck', 'wanbrow')) for ident in ids)
            or any(r['plan'][0] < -128 or r['world'][1] > 60 for r in group_rows)):
        codes.append('HILL_CUTTINGS_UNRESOLVED')
    codes.append('URBAN_GROUND_UNRESOLVED')
    return list(dict.fromkeys(codes))


def blocks_for(group_rows, codes):
    kinds = {r['kind'] for r in group_rows}
    out = []
    if 'memorial' in kinds:
        out.append('3f circuit/memorial and 3b ground north')
    if kinds.intersection({'railway', 'railway-crossing', 'creek'}):
        out.append('3c railway and creek')
    if kinds.intersection({'street', 'road', 'footpath'}):
        out.append('3a-2 streets/edge and 3b ground')
    if kinds.intersection({'plot', 'building', 'frontage'}):
        out.append('3a-2 slice 3 and 3d/3e buildings/frontages')
    if 'HARBOUR_RECLAMATION' in codes:
        out.append('3a-2 slice 4 shore and step 6 harbour')
    if 'HILL_CUTTINGS_UNRESOLVED' in codes:
        out.append('step 7 hills')
    return list(dict.fromkeys(out)) or ['all dependent layout implementation']
