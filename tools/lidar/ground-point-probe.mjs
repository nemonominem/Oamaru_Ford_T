/**
 * Line-14 diagnostic (new file): rendered-ground probe at exact world points, for attributing
 * drawn-traffic differences to the ground owner-id register. Runs in BOTH trees: the clean HEAD
 * worktree (BEFORE) and the edited working tree (AFTER); AFTER-only fields are feature-detected.
 *
 *   OAMARU_TOWN=1911 npx tsx tools/lidar/ground-point-probe.mjs <points.json> <out.jsonl>
 *
 * <points.json> is a JSON array of [x, z] pairs (or {"x":..,"z":..} objects). One JSONL row per
 * point: rendered height, full/base sample height+surface, gutter dip at reach 0, and — only in
 * the AFTER tree, which exports sampleGroundModel — the full owner breakdown (rule ids, road,
 * gutter table owner, footpath owner, mesh fields).
 */
import '../../tests/setup-node.mjs';
import { readFileSync, writeFileSync } from 'node:fs';

const terrain = await import('../../src/sim/terrain.ts');
const thames = await import('../../src/sim/thamesStreet.ts');
const { GROUND_MESH, GROUND_MESH_STEP_M } = await import('../../src/sim/countryside.ts');

const points = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const hasModel = typeof terrain.sampleGroundModel === 'function';
const compact = process.env.PROBE_COMPACT === '1';
const options = { meshReachM: GROUND_MESH_STEP_M, groundMesh: GROUND_MESH };

const rows = points.map((p) => {
  const [x, z] = Array.isArray(p) ? p : [p.x, p.z];
  const full = terrain.getTerrainHeightAndSurface(x, z);
  const base = terrain.getTerrainHeightAndSurface(x, z, true, true);
  const row = {
    x,
    z,
    renderedHeight: terrain.getRenderedGroundHeight(x, z),
    fullHeight: full.height,
    fullSurface: full.surface,
    baseSampleHeight: base.height,
    baseSampleSurface: base.surface,
    gutterDipReach0: thames.gutterDip(x, z, 0),
  };
  if (hasModel) {
    const m = terrain.sampleGroundModel(x, z, options);
    row.model = compact
      ? {
          rule: m.rule, ruleId: m.ruleId, roadId: m.roadId, roadLift: m.roadLift,
          gutterDipAtReach0: m.gutterDipAtReach0, gutterRuleId: m.gutterRuleId,
          gutterTableOwnerId: m.gutterTableOwnerId, gutterSide: m.gutterSide, gutterSpanIndex: m.gutterSpanIndex,
          footpathId: m.footpathId, renderedRule: m.renderedRule, renderedRuleId: m.renderedRuleId,
          renderedHeight: m.renderedHeight, baseSampleHeight: m.baseSampleHeight, fullHeight: m.fullHeight,
          baseSampleRule: m.baseSampleRule, baseSampleRuleId: m.baseSampleRuleId, surface: m.surface,
        }
      : m;
  }
  return row;
});

writeFileSync(process.argv[3], rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
console.log(`probed ${rows.length} points; sampleGroundModel ${hasModel ? 'present (AFTER)' : 'absent (BEFORE)'}`);
