"""Compare two detailed ground exports without hiding schema or owner changes.

Env (repo-relative or absolute): OAMARU_LIDAR_BEFORE, OAMARU_LIDAR_AFTER,
OAMARU_LIDAR_COMPARE_OUT (defaults to AFTER). Writes comparison.json/.md and
<layout>-changes.jsonl beneath OUT. New AFTER fields are reported separately;
removed fields, key/world changes, now common-field differences and unowned
1911 changes fail the comparison.
"""
from collections import Counter
from itertools import zip_longest
import hashlib
import json
import os
from pathlib import Path

from lidar_common import REPO


def path_from_env(name, default=None):
    value = os.environ.get(name, default)
    if not value:
        raise ValueError(f'{name} is required')
    path = Path(value)
    return path if path.is_absolute() else REPO / path


BEFORE = path_from_env('OAMARU_LIDAR_BEFORE')
AFTER = path_from_env('OAMARU_LIDAR_AFTER')
OUT = path_from_env('OAMARU_LIDAR_COMPARE_OUT', str(AFTER))
OUT.mkdir(parents=True, exist_ok=True)

OWNER_FIELDS = (
    'rule', 'ruleId', 'ruleIds', 'baseSampleRule', 'baseSampleRuleId', 'baseSampleRuleIds',
    'renderedRule', 'renderedRuleId', 'renderedRuleIds', 'roadId', 'roadAtId', 'footpathId',
    'gutterRuleId', 'gutterTableOwnerId', 'meshGutterRuleId', 'meshGutterTableOwnerId', 'meshRuleId',
)
VALUE_FIELDS = (
    'surface', 'baseSampleSurface', 'baseSampleHeight', 'fullHeight', 'renderedHeight', 'meshHeight',
    'roadId', 'roadAtId', 'footpathId', 'gutterRuleId', 'gutterTableOwnerId',
    'meshGutterRuleId', 'meshGutterTableOwnerId',
)
PROOF_FIELDS = tuple(dict.fromkeys(OWNER_FIELDS + VALUE_FIELDS))


def rows(path):
    with path.open() as handle:
        for line in handle:
            yield json.loads(line)


def sha256(path):
    digest = hashlib.sha256()
    with path.open('rb') as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()


def owner(row):
    return f"{row.get('rule')} / {row.get('ruleId')}"


def main():
    summary = {
        'before': str(BEFORE),
        'after': str(AFTER),
        'rule': 'New AFTER fields are schema additions, not behaviour differences. Every shared field is compared at identical key/world. Now shared-field differences and unowned 1911 changes fail.',
        'layouts': {},
    }
    ok = True
    for layout in ('now', '1911'):
        change_path = OUT / f'{layout}-changes.jsonl'
        layout_summary = {'files': {}}
        with change_path.open('w') as sink:
            for row_type in ('targets', 'grid'):
                before_path = BEFORE / f'ground-{row_type}-{layout}.jsonl'
                after_path = AFTER / f'ground-{row_type}-{layout}.jsonl'
                compared = changed = unowned = 0
                fields = Counter()
                transitions = Counter()
                additions = None
                for before, after in zip_longest(rows(before_path), rows(after_path)):
                    assert before is not None and after is not None, f'{layout} {row_type}: row count differs'
                    compared += 1
                    assert before['key'] == after['key'] and before['world'] == after['world'], f"{layout} {row_type}: key/world changed at {before['key']}"
                    removed = set(before) - set(after)
                    assert not removed, f"{layout} {row_type}: removed fields {sorted(removed)} at {before['key']}"
                    row_additions = set(after) - set(before)
                    if additions is None:
                        additions = row_additions
                    assert row_additions == additions, f"{layout} {row_type}: inconsistent schema additions at {before['key']}"
                    changed_fields = sorted(
                        key for key in set(before) | set(after)
                        if key not in additions and before.get(key) != after.get(key)
                    )
                    if not changed_fields:
                        continue
                    changed += 1
                    fields.update(changed_fields)
                    before_owner = owner(before)
                    after_owner = owner(after)
                    if not before.get('ruleId') or not after.get('ruleId'):
                        unowned += 1
                    transitions[f'{before_owner} -> {after_owner}'] += 1
                    before_ids = []
                    for field in ('ruleId', 'ruleIds', 'baseSampleRuleId', 'baseSampleRuleIds', 'renderedRuleId', 'renderedRuleIds'):
                        value = before.get(field)
                        before_ids.extend(v for v in (value if isinstance(value, list) else [value]) if v)
                    record = {
                        'rowType': row_type,
                        'key': before['key'],
                        'world': before['world'],
                        'changedFields': changed_fields,
                        'removedRule': before_owner,
                        'ownerId': after_owner,
                        'removedNowRuleIds': sorted({v for v in before_ids if v.startswith(('hardcoded:', 'now-table:', 'thames-gutter:'))}),
                        'before': {key: before.get(key) for key in PROOF_FIELDS},
                        'after': {key: after.get(key) for key in PROOF_FIELDS},
                        'ownerProof': [
                            {'field': key, 'before': before.get(key), 'after': after.get(key)}
                            for key in PROOF_FIELDS if before.get(key) != after.get(key)
                        ],
                    }
                    sink.write(json.dumps(record, separators=(',', ':')) + '\n')
                file_summary = {
                    'rowsCompared': compared,
                    'commonFieldDifferenceRows': changed,
                    'unownedChangedRows': unowned,
                    'schemaAdditions': sorted(additions or []),
                    'changedFields': dict(fields.most_common()),
                    'byRemovedRuleAndOwner': dict(transitions.most_common()),
                    'beforeSha256': sha256(before_path),
                    'afterSha256': sha256(after_path),
                }
                layout_summary['files'][row_type] = file_summary
                if layout == 'now' and changed:
                    ok = False
                if unowned:
                    ok = False
                print(f"{layout} {row_type}: compared {compared}; common-field differences {changed}; unowned {unowned}; schema additions {sorted(additions or [])}")
        layout_summary['changeRegister'] = str(change_path)
        layout_summary['changeRegisterBytes'] = change_path.stat().st_size
        layout_summary['changeRegisterSha256'] = sha256(change_path)
        layout_summary['totalCommonFieldDifferenceRows'] = sum(item['commonFieldDifferenceRows'] for item in layout_summary['files'].values())
        layout_summary['totalUnownedChangedRows'] = sum(item['unownedChangedRows'] for item in layout_summary['files'].values())
        summary['layouts'][layout] = layout_summary
    summary['status'] = 'PASS' if ok else 'FAIL'
    (OUT / 'comparison.json').write_text(json.dumps(summary, indent=2, sort_keys=True))
    lines = [
        '# Detailed ground export comparison', '',
        f"- BEFORE: `{BEFORE}`", f"- AFTER: `{AFTER}`",
        '- New AFTER fields are reported as schema additions, never hidden in behaviour counts.',
        '- Every shared field is compared at identical key/world; removed fields and key/world changes fail.', '',
    ]
    for layout in ('now', '1911'):
        item = summary['layouts'][layout]
        lines.append(f"## {layout}")
        lines.append('')
        for row_type, file_summary in item['files'].items():
            lines.append(
                f"- {row_type}: compared {file_summary['rowsCompared']}; common-field differences **{file_summary['commonFieldDifferenceRows']}**; "
                f"unowned **{file_summary['unownedChangedRows']}**; schema additions `{file_summary['schemaAdditions']}`"
            )
        lines.append(f"- Full removed-rule/after-owner register: `{item['changeRegister']}` ({item['changeRegisterBytes']} bytes, SHA256 {item['changeRegisterSha256']})")
        lines.append('')
    lines += [
        'No 1911 difference is accepted for shipping by this comparison. Each remains subject to its own evidence, independent review and Gilles acceptance.',
        '', f"GROUND COMPARISON {summary['status']}", '',
    ]
    (OUT / 'comparison.md').write_text('\n'.join(lines))
    print(f"comparison: {OUT / 'comparison.json'}")
    print(f"GROUND COMPARISON {summary['status']}")
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
