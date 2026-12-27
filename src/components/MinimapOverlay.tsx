import { THAMES_KERB, THAMES_KERB_HALF, behindKerb } from '../sim/thamesStreet';
import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Map as MapIcon, Maximize2, X } from 'lucide-react';
import { CAPE_FOOT, HARBOUR_WORKS } from '../sim/harbour1914';
import { OAMARU_HISTORICAL_BUILDINGS } from '../sim/historicalBuildings';
import { WaitingMapPoint } from '../sim/passengers';
import { CIRCUIT_CHECKPOINTS, CIRCUIT_LOOP_POINTS, ROAD_RIBBON_SPECS, SIDE_STREET_BLOCKADES } from '../sim/terrain';
import { RaceEntrantCategory, TrialMode, VehicleState } from '../sim/types';

export interface MinimapSharedData {
  telemetry: VehicleState;
  trialMode?: TrialMode;
  rivals?: { x: number; z: number; category?: RaceEntrantCategory }[];
  trainPos?: { x: number; z: number } | null;
  piperPos?: { x: number; z: number; down: boolean } | null;
  waitingPassengers?: WaitingMapPoint[];
  passengerTarget?: { x: number; z: number; label: string; name: string } | null;
  errandTarget?: { x: number; z: number; label: string; isDropoff: boolean } | null;
  hasStartedOnce?: boolean;
}

interface MinimapOverlayProps extends MinimapSharedData {
  showMapWidget?: boolean;
  onOpenFullMap?: () => void;
  objectiveSlot?: React.ReactNode;
}

const VIEW_RADIUS = 135; // meters visible from center to edge
const MAP_SIZE = 196; // px

export const CircuitMapSvg: React.FC<
  MinimapSharedData & { viewRadius?: number; className?: string }
> = ({
  telemetry,
  trialMode = 'pre-race',
  rivals = [],
  trainPos = null,
  piperPos = null,
  waitingPassengers = [],
  passengerTarget = null,
  errandTarget = null,
  hasStartedOnce = false,
  viewRadius = VIEW_RADIUS,
  className = 'block w-full h-auto',
}) => {
  const [activeBuildingId, setActiveBuildingId] = useState<string | null>(null);
  const px = telemetry.x;
  const pz = telemetry.z;

  const toMapX = (wx: number) => ((wx - px) / (viewRadius * 2)) * MAP_SIZE + MAP_SIZE * 0.5;
  const toMapY = (wz: number) => ((wz - pz) / (viewRadius * 2)) * MAP_SIZE + MAP_SIZE * 0.5;

  const headingDeg = 180 - (telemetry.yaw * 180) / Math.PI;
  const scalePx = MAP_SIZE / (viewRadius * 2);

  const nearbyBuildings = OAMARU_HISTORICAL_BUILDINGS.filter(
    (b) => Math.hypot(b.x - px, b.z - pz) <= viewRadius + 28
  );

  let closestName = '';
  let closestDist = Infinity;
  for (const b of OAMARU_HISTORICAL_BUILDINGS) {
    const d = Math.hypot(b.x - px, b.z - pz);
    if (d < closestDist) {
      closestDist = d;
      closestName = b.name;
    }
  }

  const circuitPointsAttr = CIRCUIT_LOOP_POINTS.map(
    ([cx, cz]) => `${toMapX(cx).toFixed(1)},${toMapY(cz).toFixed(1)}`
  ).join(' ');
  const nextCp = CIRCUIT_CHECKPOINTS[telemetry.nextSector] ?? CIRCUIT_CHECKPOINTS[0];

  const compassDir = (tx: number, tz: number) => {
    const dx = tx - px;
    const dz = tz - pz;
    const angle = Math.atan2(dx, -dz);
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const idx = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
    return dirs[idx];
  };

  return (
    <svg
      width={MAP_SIZE}
      height={MAP_SIZE}
      viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}
      className={className}
    >
      {/* Oamaru Harbour Water (East of x=107) */}
      <rect x={toMapX(107)} y={-400} width={500} height={900} fill="#1f3a48" />

      {/* Harbour works (C-190), from the table that draws them */}
      <polygon
        points={[...CAPE_FOOT.sections.map((s) => [s[0], s[1]]), ...[...CAPE_FOOT.sections].reverse().map((s) => [s[0], s[4]])]
          .map(([x, z]) => `${toMapX(x)},${toMapY(z)}`)
          .join(' ')}
        fill="#4f5a45"
      />
      {HARBOUR_WORKS.map((w) => (
        <polyline
          key={w.id}
          points={w.line.map(([x, z]) => `${toMapX(x)},${toMapY(z)}`).join(' ')}
          fill="none"
          stroke="#8f9089"
          strokeWidth={w.topWidthM * scalePx}
        />
      ))}

      {/* Sumpter Wharf Deck */}
      <rect
        x={toMapX(104)}
        y={toMapY(-7.2)}
        width={64 * scalePx}
        height={14.4 * scalePx}
        fill="#6c5840"
      />

      {/* Road Network */}
      <rect
        x={toMapX(behindKerb('west', 0.5))}
        y={toMapY(-7.2)}
        width={(104 - behindKerb('west', 0.5)) * scalePx}
        height={14.4 * scalePx}
        fill="#7b705e"
      />
      <rect
        x={toMapX(12)}
        y={toMapY(-7.2)}
        width={92 * scalePx}
        height={14.4 * scalePx}
        fill="#57534e"
      />
      <rect
        x={toMapX(-30.8)}
        y={toMapY(-95)}
        width={13.6 * scalePx}
        height={217 * scalePx}
        fill="#6e6454"
      />
      <rect
        x={toMapX(-159)}
        y={toMapY(-74.8)}
        width={261 * scalePx}
        height={13.6 * scalePx}
        fill="#7b705e"
      />
      <rect
        x={toMapX(THAMES_KERB.west)}
        y={toMapY(-105)}
        width={THAMES_KERB_HALF * 2 * scalePx}
        height={230 * scalePx}
        fill="#7b705e"
      />
      <rect
        x={toMapX(-159.2)}
        y={toMapY(-80)}
        width={14.4 * scalePx}
        height={205 * scalePx}
        fill="#7b705e"
      />
      <rect
        x={toMapX(88.2)}
        y={toMapY(-95)}
        width={13.6 * scalePx}
        height={230 * scalePx}
        fill="#7b705e"
      />
      <rect
        x={toMapX(-160)}
        y={toMapY(110.8)}
        width={262 * scalePx}
        height={14.4 * scalePx}
        fill="#7b705e"
      />
      {ROAD_RIBBON_SPECS.filter((r) => r.id.startsWith('harbour-street')).map((r) => (
        <rect
          key={r.id}
          x={toMapX(r.xMin)}
          y={toMapY(r.zMin)}
          width={(r.xMax - r.xMin) * scalePx}
          height={(r.zMax - r.zMin) * scalePx}
          fill="#7b705e"
        />
      ))}

      {/* 6-Leg Race Circuit Route Outline */}
      <polygon
        points={circuitPointsAttr}
        fill="none"
        stroke="#D4A656"
        strokeWidth={1.7}
        strokeDasharray="4 3"
        opacity={0.78}
      />

      {/* Natural Side-Street Blockades (open split posts in Pre-Race, sealed crimson bar in Race) */}
      {SIDE_STREET_BLOCKADES.map((blk) => {
        const bx = toMapX(blk.x);
        const by = toMapY(blk.z);
        const deg = (blk.yaw * 180) / Math.PI;
        return (
          <g key={blk.id} transform={`translate(${bx}, ${by}) rotate(${deg})`}>
            {trialMode === 'race' ? (
              <rect
                x={-5.5}
                y={-1.6}
                width={11}
                height={3.2}
                rx={0.8}
                fill="#b84a39"
                stroke="#1b1612"
                strokeWidth={0.6}
              />
            ) : (
              <>
                <rect
                  x={-5.5}
                  y={-1.4}
                  width={2.8}
                  height={2.8}
                  rx={0.6}
                  fill="#c89a4b"
                  stroke="#1b1612"
                  strokeWidth={0.5}
                />
                <rect
                  x={2.7}
                  y={-1.4}
                  width={2.8}
                  height={2.8}
                  rx={0.6}
                  fill="#c89a4b"
                  stroke="#1b1612"
                  strokeWidth={0.5}
                />
              </>
            )}
          </g>
        );
      })}

      {/* Start / Finish Banner Line at (-56, 0) */}
      {hasStartedOnce && (
        <line
          x1={toMapX(-56)}
          y1={toMapY(-7.2)}
          x2={toMapX(-56)}
          y2={toMapY(7.2)}
          stroke="#F6F1E7"
          strokeWidth={2.2}
          strokeDasharray="2 1.5"
        />
      )}

      {/* Next Circuit Checkpoint Marker */}
      <circle
        cx={toMapX(nextCp.x)}
        cy={toMapY(nextCp.z)}
        r={4.2}
        fill="none"
        stroke="#73c991"
        strokeWidth={1.4}
      />

      {/* Historical Whitestone Buildings (C-030/C-067: reserve squares & markers, nudge clear, draw labels on top) */}
      {(() => {
        const bw = viewRadius > 150 ? 10 : 14;
        const bh = viewRadius > 150 ? 10 : 14;
        interface LabelBox {
          left: number;
          right: number;
          top: number;
          bottom: number;
        }
        const occupied: LabelBox[] = [
          // Reserve center player chevron
          {
            left: MAP_SIZE * 0.5 - 12,
            right: MAP_SIZE * 0.5 + 12,
            top: MAP_SIZE * 0.5 - 12,
            bottom: MAP_SIZE * 0.5 + 12,
          },
          // Reserve next circuit checkpoint ring
          {
            left: toMapX(nextCp.x) - 6,
            right: toMapX(nextCp.x) + 6,
            top: toMapY(nextCp.z) - 6,
            bottom: toMapY(nextCp.z) + 6,
          },
        ];

        // Reserve all visible building squares so labels never land across any building glyph
        for (const b of nearbyBuildings) {
          const bx = toMapX(b.x);
          const by = toMapY(b.z);
          if (bx < -bw || bx > MAP_SIZE + bw || by < -bh || by > MAP_SIZE + bh) continue;
          occupied.push({
            left: bx - bw * 0.5 - 1,
            right: bx + bw * 0.5 + 1,
            top: by - bh * 0.5 - 1,
            bottom: by + bh * 0.5 + 1,
          });
        }

        // Reserve waiting-passenger initial circles so building labels never collide with them
        for (const wp of waitingPassengers) {
          const mx = toMapX(wp.x);
          const my = toMapY(wp.z);
          const dx = mx - MAP_SIZE * 0.5;
          const dy = my - MAP_SIZE * 0.5;
          const maxHalf = MAP_SIZE * 0.5 - 10;
          const off = Math.abs(dx) > maxHalf || Math.abs(dy) > maxHalf;
          const cx = off ? MAP_SIZE * 0.5 + dx / (Math.max(Math.abs(dx), Math.abs(dy)) / maxHalf) : mx;
          const cy = off ? MAP_SIZE * 0.5 + dy / (Math.max(Math.abs(dx), Math.abs(dy)) / maxHalf) : my;
          occupied.push({ left: cx - 9, right: cx + 9, top: cy - 9, bottom: cy + 9 });
        }

        if (trainPos) {
          const tx = toMapX(trainPos.x);
          const ty = toMapY(trainPos.z);
          occupied.push({ left: tx - 6.5, right: tx + 6.5, top: ty - 3.5, bottom: ty + 3.5 });
        }
        if (piperPos) {
          const pmx = toMapX(piperPos.x);
          const pmy = toMapY(piperPos.z);
          occupied.push({ left: pmx - 4.5, right: pmx + 4.5, top: pmy - 4.5, bottom: pmy + 4.5 });
        }
        for (const rv of rivals) {
          const rmx = toMapX(rv.x);
          const rmy = toMapY(rv.z);
          occupied.push({ left: rmx - 4.5, right: rmx + 4.5, top: rmy - 4.5, bottom: rmy + 4.5 });
        }
        if (passengerTarget) {
          const tx = toMapX(passengerTarget.x);
          const ty = toMapY(passengerTarget.z);
          const dx = tx - MAP_SIZE * 0.5;
          const dy = ty - MAP_SIZE * 0.5;
          const maxHalf = MAP_SIZE * 0.5 - 11;
          const offMap = Math.abs(dx) > maxHalf || Math.abs(dy) > maxHalf;
          const sc = offMap ? Math.max(Math.abs(dx), Math.abs(dy)) / maxHalf : 1;
          const pxPlot = MAP_SIZE * 0.5 + dx / sc;
          const pyPlot = MAP_SIZE * 0.5 + dy / sc;
          occupied.push({ left: pxPlot - 8, right: pxPlot + 8, top: pyPlot - 8, bottom: pyPlot + 8 });
        }
        if (errandTarget) {
          const ex = toMapX(errandTarget.x);
          const ey = toMapY(errandTarget.z);
          occupied.push({ left: ex - 8, right: ex + 8, top: ey - 8, bottom: ey + 8 });
        }

        const intersects = (a: LabelBox, b: LabelBox) =>
          a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

        const compactBuildingLabel = (name: string): string => {
          const first = name.split(' ')[0];
          if (first === 'Oamaru') {
            if (name.includes('Mail')) return 'Mail';
            if (name.includes('Courthouse')) return 'Courthouse';
            if (name.includes('Town Hall')) return 'Town Hall';
            if (name.includes('Port')) return 'Port';
          }
          if (first === 'Bank' && name.includes('Wales')) return 'NSW Bank';
          if (first === 'Bank' && name.includes('Zealand')) return 'BNZ';
          if (first === 'Queen’s' || first === "Queen's") return "Queen's";
          if (first === 'Sailors’' || first === "Sailors'") return 'Sailors';
          if (first === "Meek's") return 'Elevator';
          return first.replace(/[.,]/g, '');
        };

        const prioritized = [...nearbyBuildings].sort((a, b) => {
          const aPri = a.id === activeBuildingId ? -2 : a.name === closestName ? -1 : 0;
          const bPri = b.id === activeBuildingId ? -2 : b.name === closestName ? -1 : 0;
          if (aPri !== bPri) return aPri - bPri;
          return Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz);
        });

        const placedLabels: {
          id: string;
          x: number;
          y: number;
          anchor: 'middle' | 'start' | 'end';
          text: string;
          highlight: boolean;
        }[] = [];

        for (const b of prioritized) {
          const bx = toMapX(b.x);
          const by = toMapY(b.z);
          if (bx < 4 || bx > MAP_SIZE - 4 || by < 4 || by > MAP_SIZE - 4) continue;
          const text = compactBuildingLabel(b.name);
          const estW = Math.max(18, text.length * 5.2 + 8);
          const estH = 11.5;

          const makeBelow = (dx = 0, dy = 0) => ({
            x: bx + dx,
            y: by + bh * 0.5 + 8.5 + dy,
            anchor: 'middle' as const,
            box: {
              left: bx + dx - estW * 0.5,
              right: bx + dx + estW * 0.5,
              top: by + bh * 0.5 + 0.5 + dy,
              bottom: by + bh * 0.5 + 0.5 + estH + dy,
            },
          });
          const makeAbove = (dx = 0, dy = 0) => ({
            x: bx + dx,
            y: by - bh * 0.5 - 3.2 + dy,
            anchor: 'middle' as const,
            box: {
              left: bx + dx - estW * 0.5,
              right: bx + dx + estW * 0.5,
              top: by - bh * 0.5 - 3.2 - 8.5 + dy,
              bottom: by - bh * 0.5 - 0.5 + dy,
            },
          });
          const makeRight = (dx = 0, dy = 0) => ({
            x: bx + bw * 0.5 + 3 + dx,
            y: by + 2.5 + dy,
            anchor: 'start' as const,
            box: {
              left: bx + bw * 0.5 + 1 + dx,
              right: bx + bw * 0.5 + 3 + estW + dx,
              top: by - 5.5 + dy,
              bottom: by + 6 + dy,
            },
          });
          const makeLeft = (dx = 0, dy = 0) => ({
            x: bx - bw * 0.5 - 3 + dx,
            y: by + 2.5 + dy,
            anchor: 'end' as const,
            box: {
              left: bx - bw * 0.5 - 3 - estW + dx,
              right: bx - bw * 0.5 - 1 + dx,
              top: by - 5.5 + dy,
              bottom: by + 6 + dy,
            },
          });

          // Primary 4 anchors, then nudged variants so dense clusters clear adjacent building squares
          const candidates = [
            makeBelow(0, 0),
            makeAbove(0, 0),
            makeRight(0, 0),
            makeLeft(0, 0),
            makeBelow(-9, 0),
            makeBelow(9, 0),
            makeAbove(-9, 0),
            makeAbove(9, 0),
            makeRight(0, -7),
            makeRight(0, 7),
            makeLeft(0, -7),
            makeLeft(0, 7),
            makeBelow(0, 5),
            makeAbove(0, -5),
            makeBelow(-16, 0),
            makeBelow(16, 0),
            makeAbove(-16, 0),
            makeAbove(16, 0),
          ];

          for (const cand of candidates) {
            if (
              cand.box.left < 2 ||
              cand.box.right > MAP_SIZE - 2 ||
              cand.box.top < 2 ||
              cand.box.bottom > MAP_SIZE - 2
            ) {
              continue;
            }
            if (occupied.some((occ) => intersects(cand.box, occ))) continue;
            occupied.push(cand.box);
            const isNearest = b.name === closestName && closestDist < 42;
            const isSelected = b.id === activeBuildingId;
            placedLabels.push({
              id: b.id,
              x: cand.x,
              y: cand.y,
              anchor: cand.anchor,
              text,
              highlight: isSelected || isNearest,
            });
            break;
          }
        }

        return (
          <>
            {/* Building Squares */}
            {nearbyBuildings.map((b) => {
              const bx = toMapX(b.x);
              const by = toMapY(b.z);
              const isNearest = b.name === closestName && closestDist < 42;
              const isSelected = b.id === activeBuildingId;
              return (
                <g
                  key={b.id}
                  onMouseEnter={() => setActiveBuildingId(b.id)}
                  onMouseLeave={() => setActiveBuildingId((prev) => (prev === b.id ? null : prev))}
                  onClick={() => setActiveBuildingId((prev) => (prev === b.id ? null : b.id))}
                  className="cursor-pointer"
                >
                  <title>{`${b.name} — ${b.streetLocation}`}</title>
                  <rect
                    x={bx - bw * 0.5}
                    y={by - bh * 0.5}
                    width={bw}
                    height={bh}
                    rx={1.5}
                    fill={isSelected || isNearest ? '#e6c278' : '#cfc2a6'}
                    stroke={isSelected ? '#ffffff' : '#3b3328'}
                    strokeWidth={isSelected ? 1.3 : 1}
                  />
                </g>
              );
            })}

            {/* Harbour Shunting Steam Locomotive */}
            {trainPos && (
              <g transform={`translate(${toMapX(trainPos.x)}, ${toMapY(trainPos.z)})`}>
                <rect
                  x={-5.5}
                  y={-2.5}
                  width={11}
                  height={5}
                  rx={1}
                  fill="#8ea4b5"
                  stroke="#161411"
                  strokeWidth={0.8}
                />
              </g>
            )}

            {/* Moving Race Competitors */}
            {rivals.map((rv, idx) => {
              const fill =
                rv.category === 'van'
                  ? '#e6a945'
                  : rv.category === 'bicycle'
                    ? '#6eb6e6'
                    : rv.category === 'motorcycle'
                    ? '#c9d3c4'
                    : rv.category === 'animal'
                      ? '#7ad696'
                      : '#b94d44';
              const radius =
                rv.category === 'van'
                  ? 3.8
                  : rv.category === 'car' || !rv.category
                    ? 3.4
                    : rv.category === 'bicycle' || rv.category === 'motorcycle'
                      ? 2.9
                      : 2.6;
              return (
                <circle
                  key={`rival-${idx}`}
                  cx={toMapX(rv.x)}
                  cy={toMapY(rv.z)}
                  r={radius}
                  fill={fill}
                  stroke="#161411"
                  strokeWidth={0.95}
                />
              );
            })}

            {/* Scottish Bagpiper Marker */}
            {piperPos && (
              <circle
                cx={toMapX(piperPos.x)}
                cy={toMapY(piperPos.z)}
                r={piperPos.down ? 2.4 : 3.2}
                fill={piperPos.down ? '#9e473f' : '#2f9460'}
                stroke="#f2e6c9"
                strokeWidth={0.9}
              />
            )}

            {/* Waiting Hitchhiking Passengers */}
            {waitingPassengers.map((wp) => {
              const mx = toMapX(wp.x);
              const my = toMapY(wp.z);
              const dx = mx - MAP_SIZE * 0.5;
              const dy = my - MAP_SIZE * 0.5;
              const margin = 10;
              const maxHalf = MAP_SIZE * 0.5 - margin;
              const isOffMap = Math.abs(dx) > maxHalf || Math.abs(dy) > maxHalf;

              if (!isOffMap) {
                return (
                  <g key={wp.id} transform={`translate(${mx}, ${my})`}>
                    <title>{`${wp.name} (${wp.roleLabel}) — ${wp.pickupLabel}`}</title>
                    {wp.isInstructor && (
                      <circle
                        cx={0}
                        cy={0}
                        r={7.2}
                        fill="none"
                        stroke="#f0c65d"
                        strokeWidth={1.1}
                        strokeDasharray="2 1.5"
                      />
                    )}
                    <circle
                      cx={0}
                      cy={0}
                      r={5.0}
                      fill={wp.color}
                      stroke={wp.isInstructor ? '#fff3cf' : '#161411'}
                      strokeWidth={1.1}
                    />
                    <text x={0} y={2.1} textAnchor="middle" fontSize="6.2" fontWeight="800" fill="#161411">
                      {wp.initial}
                    </text>
                  </g>
                );
              }

              const scale = Math.max(Math.abs(dx), Math.abs(dy)) / maxHalf;
              const ex = MAP_SIZE * 0.5 + dx / scale;
              const ey = MAP_SIZE * 0.5 + dy / scale;
              const angDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
              return (
                <g key={wp.id} transform={`translate(${ex}, ${ey})`}>
                  <title>{`${wp.name} (${Math.round(Math.hypot(wp.x - px, wp.z - pz))}m ${compassDir(wp.x, wp.z)})`}</title>
                  <g transform={`rotate(${angDeg})`}>
                    <polygon points="8,0 3,-3.2 3,3.2" fill={wp.color} stroke="#161411" strokeWidth={0.7} />
                  </g>
                  <circle cx={0} cy={0} r={5.4} fill={wp.color} stroke="#161411" strokeWidth={1.0} />
                  <text x={0} y={2.1} textAnchor="middle" fontSize="6.2" fontWeight="800" fill="#161411">
                    {wp.initial}
                  </text>
                </g>
              );
            })}

            {/* Active Passenger Destination Target */}
            {passengerTarget &&
              (() => {
                const tx = toMapX(passengerTarget.x);
                const ty = toMapY(passengerTarget.z);
                const dx = tx - MAP_SIZE * 0.5;
                const dy = ty - MAP_SIZE * 0.5;
                const maxHalf = MAP_SIZE * 0.5 - 11;
                const offMap = Math.abs(dx) > maxHalf || Math.abs(dy) > maxHalf;
                const sc = offMap ? Math.max(Math.abs(dx), Math.abs(dy)) / maxHalf : 1;
                const pxPlot = MAP_SIZE * 0.5 + dx / sc;
                const pyPlot = MAP_SIZE * 0.5 + dy / sc;
                return (
                  <g transform={`translate(${pxPlot}, ${pyPlot})`}>
                    <title>{`Dropoff: ${passengerTarget.label}`}</title>
                    <circle cx={0} cy={0} r={6.8} fill="none" stroke="#5ec2e6" strokeWidth={1.5} />
                    <polygon points="0,-4 4,0 0,4 -4,0" fill="#5ec2e6" stroke="#161411" strokeWidth={0.8} />
                  </g>
                );
              })()}

            {/* Active 1914 Chauffeur Errand Target */}
            {errandTarget && (
              <g transform={`translate(${toMapX(errandTarget.x)}, ${toMapY(errandTarget.z)})`}>
                <circle
                  cx={0}
                  cy={0}
                  r={7}
                  fill="none"
                  stroke={errandTarget.isDropoff ? '#f2b950' : '#5ecb8b'}
                  strokeWidth={1.6}
                />
                <polygon
                  points="0,-4.5 4.5,0 0,4.5 -4.5,0"
                  fill={errandTarget.isDropoff ? '#f2b950' : '#5ecb8b'}
                  stroke="#161411"
                  strokeWidth={0.8}
                />
              </g>
            )}

            {/* Player Model T Directional Arrow */}
            <g transform={`translate(${MAP_SIZE * 0.5}, ${MAP_SIZE * 0.5}) rotate(${headingDeg})`}>
              <circle cx={0} cy={0} r={8.5} fill="rgba(212, 166, 86, 0.22)" />
              <polygon
                points="0,-7 5,5.5 0,2.8 -5,5.5"
                fill="#D4A656"
                stroke="#161411"
                strokeWidth={1.2}
              />
            </g>

            {/* Building Labels rendered last (z-order above all squares & map markers) */}
            <g className="pointer-events-none">
              {placedLabels.map((lbl) => (
                <text
                  key={`lbl-${lbl.id}`}
                  x={lbl.x}
                  y={lbl.y}
                  textAnchor={lbl.anchor}
                  fontSize="6.6"
                  fontWeight={lbl.highlight ? '700' : '500'}
                  fill={lbl.highlight ? '#f7dc9b' : '#d5cab7'}
                  stroke="#181511"
                  strokeWidth={2.2}
                  paintOrder="stroke"
                >
                  {lbl.text}
                </text>
              ))}
            </g>
          </>
        );
      })()}
    </svg>
  );
};

const isCompactViewport = (): boolean =>
  typeof window !== 'undefined' && (window.innerWidth < 768 || window.innerHeight < 540);

const isCompactLandscapeViewport = (): boolean =>
  typeof window !== 'undefined' && window.innerWidth >= 600 && window.innerHeight < 540;

const COMPASS_SIZE = 76;
const COMPASS_CENTER = COMPASS_SIZE * 0.5;
const COMPASS_VIEW_RADIUS = 92;

interface CompassNavTarget {
  x: number;
  z: number;
  color: string;
  kind: 'errand' | 'passenger' | 'race';
}

const PhoneCompassMinimap: React.FC<{
  telemetry: VehicleState;
  trialMode: TrialMode;
  activeTarget: CompassNavTarget | null;
  onOpenFullMap: () => void;
}> = ({ telemetry, trialMode, activeTarget, onOpenFullMap }) => {
  const px = telemetry.x;
  const pz = telemetry.z;
  const headingDeg = 180 - (telemetry.yaw * 180) / Math.PI;
  const scalePx = COMPASS_SIZE / (COMPASS_VIEW_RADIUS * 2);
  const toCompassX = (wx: number) => (wx - px) * scalePx + COMPASS_CENTER;
  const toCompassY = (wz: number) => (wz - pz) * scalePx + COMPASS_CENTER;

  const circuitPointsAttr = CIRCUIT_LOOP_POINTS.map(
    ([cx, cz]) => `${toCompassX(cx).toFixed(1)},${toCompassY(cz).toFixed(1)}`
  ).join(' ');

  let turnGlyph = '';
  let turnKind: 'none' | 'straight' | 'left' | 'right' | 'uturn' = 'none';
  let targetDistM = 0;
  let bearingDeg = 0;

  if (activeTarget) {
    const dx = activeTarget.x - px;
    const dz = activeTarget.z - pz;
    targetDistM = Math.round(Math.hypot(dx, dz));
    const fwdX = Math.sin(telemetry.yaw);
    const fwdZ = Math.cos(telemetry.yaw);
    const leftX = Math.cos(telemetry.yaw);
    const leftZ = -Math.sin(telemetry.yaw);
    const fDot = dx * fwdX + dz * fwdZ;
    const lDot = dx * leftX + dz * leftZ;
    const relRad = Math.atan2(lDot, fDot);
    bearingDeg = (Math.atan2(dx, -dz) * 180) / Math.PI;

    if (Math.abs(relRad) > 2.4) {
      turnGlyph = '↺';
      turnKind = 'uturn';
    } else if (relRad > 0.35) {
      turnGlyph = '↰';
      turnKind = 'left';
    } else if (relRad < -0.35) {
      turnGlyph = '↱';
      turnKind = 'right';
    } else {
      turnGlyph = '↑';
      turnKind = 'straight';
    }
  }

  return (
    <button
      type="button"
      data-testid="compass-minimap"
      data-turn-cue={turnKind}
      onClick={onOpenFullMap}
      aria-label={
        activeTarget
          ? `Open full circuit map (${activeTarget.kind} ${turnKind} ${targetDistM} metres)`
          : 'Open full circuit map'
      }
      title="Tap for full 1914 Map & Journal"
      className="pointer-events-auto relative flex h-[76px] w-[76px] shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#D4A656]/75 bg-[#161411]/95 shadow-xl transition-transform active:scale-95 cursor-pointer touch-manipulation"
    >
      <svg
        width={COMPASS_SIZE}
        height={COMPASS_SIZE}
        viewBox={`0 0 ${COMPASS_SIZE} ${COMPASS_SIZE}`}
        className="pointer-events-none block h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <clipPath id="oamaru-compass-dial-clip">
            <circle cx={COMPASS_CENTER} cy={COMPASS_CENTER} r={COMPASS_CENTER - 9} />
          </clipPath>
        </defs>

        {/* Outer brass bezel & inner dark dial */}
        <circle
          cx={COMPASS_CENTER}
          cy={COMPASS_CENTER}
          r={COMPASS_CENTER - 2.5}
          fill="none"
          stroke="rgba(212, 166, 86, 0.35)"
          strokeWidth={1.2}
        />
        <circle
          cx={COMPASS_CENTER}
          cy={COMPASS_CENTER}
          r={COMPASS_CENTER - 9}
          fill="#1f1c17"
          stroke="rgba(255, 255, 255, 0.14)"
          strokeWidth={0.9}
        />

        {/* North-up clipped local street context */}
        <g clipPath="url(#oamaru-compass-dial-clip)">
          <rect x={toCompassX(107)} y={-200} width={220} height={450} fill="#1d3847" />
          <rect
            x={toCompassX(behindKerb('west', 0.5))}
            y={toCompassY(-7.2)}
            width={(104 - behindKerb('west', 0.5)) * scalePx}
            height={14.4 * scalePx}
            fill="#6d6354"
          />
          <rect
            x={toCompassX(-30.8)}
            y={toCompassY(-95)}
            width={13.6 * scalePx}
            height={217 * scalePx}
            fill="#665d4f"
          />
          <rect
            x={toCompassX(-159)}
            y={toCompassY(-74.8)}
            width={261 * scalePx}
            height={13.6 * scalePx}
            fill="#6d6354"
          />
          <rect
            x={toCompassX(THAMES_KERB.west)}
            y={toCompassY(-105)}
            width={THAMES_KERB_HALF * 2 * scalePx}
            height={230 * scalePx}
            fill="#6d6354"
          />
          <rect
            x={toCompassX(-159.2)}
            y={toCompassY(-80)}
            width={14.4 * scalePx}
            height={205 * scalePx}
            fill="#6d6354"
          />
          <rect
            x={toCompassX(88.2)}
            y={toCompassY(-95)}
            width={13.6 * scalePx}
            height={230 * scalePx}
            fill="#6d6354"
          />
          <rect
            x={toCompassX(-160)}
            y={toCompassY(110.8)}
            width={262 * scalePx}
            height={14.4 * scalePx}
            fill="#6d6354"
          />
          <polygon
            points={circuitPointsAttr}
            fill="none"
            stroke="#D4A656"
            strokeWidth={1.1}
            strokeDasharray="2.5 2"
            opacity={0.72}
          />
          {trialMode === 'race' && activeTarget?.kind === 'race' && (
            <circle
              cx={toCompassX(activeTarget.x)}
              cy={toCompassY(activeTarget.z)}
              r={3}
              fill="#73c991"
              stroke="#161411"
              strokeWidth={0.8}
            />
          )}
        </g>

        {/* E / S / W subtle compass ticks */}
        <line x1={COMPASS_SIZE - 8} y1={COMPASS_CENTER} x2={COMPASS_SIZE - 4} y2={COMPASS_CENTER} stroke="#9E9280" strokeWidth={1.2} />
        <line x1={COMPASS_CENTER} y1={COMPASS_SIZE - 8} x2={COMPASS_CENTER} y2={COMPASS_SIZE - 4} stroke="#9E9280" strokeWidth={1.2} />
        <line x1={4} y1={COMPASS_CENTER} x2={8} y2={COMPASS_CENTER} stroke="#9E9280" strokeWidth={1.2} />

        {/* North-up Marker (N at 12 o'clock) */}
        <rect
          x={COMPASS_CENTER - 6.5}
          y={1.5}
          width={13}
          height={10.5}
          rx={3}
          fill="#161411"
          stroke="#D4A656"
          strokeWidth={0.9}
        />
        <text
          x={COMPASS_CENTER}
          y={9.4}
          textAnchor="middle"
          fontSize="7.8"
          fontWeight="800"
          fill="#E8C073"
        >
          N
        </text>

        {/* Active Objective / Race Checkpoint Perimeter Bearing Arrow */}
        {activeTarget && (
          <g transform={`translate(${COMPASS_CENTER}, ${COMPASS_CENTER}) rotate(${bearingDeg})`}>
            <polygon
              points="0,-29 3.6,-22.5 -3.6,-22.5"
              fill={activeTarget.color}
              stroke="#161411"
              strokeWidth={0.8}
            />
          </g>
        )}

        {/* Live Model T Heading Arrow */}
        <g transform={`translate(${COMPASS_CENTER}, ${COMPASS_CENTER}) rotate(${headingDeg})`}>
          <circle cx={0} cy={0} r={6.2} fill="rgba(212, 166, 86, 0.2)" />
          <polygon
            points="0,-6.4 4.6,4.8 0,2.3 -4.6,4.8"
            fill="#D4A656"
            stroke="#161411"
            strokeWidth={1.1}
          />
        </g>
      </svg>

      {/* Next-Turn Cue Badge (shown when objective or race checkpoint is active) */}
      {activeTarget && (
        <span
          data-testid="compass-turn-cue"
          className="pointer-events-none absolute bottom-[3px] left-1/2 -translate-x-1/2 flex items-center gap-0.5 rounded-full border border-white/20 bg-[#12100d]/95 px-1.5 py-[1px] font-mono-tabular text-[9px] font-bold leading-none whitespace-nowrap shadow"
          style={{ color: activeTarget.color }}
        >
          <span>{turnGlyph}</span>
          <span>{targetDistM}m</span>
        </span>
      )}
    </button>
  );
};

// C-068: on touch layouts the minimap header buttons get a 44x44 px hit area (icons unchanged).
// Mirrors App.tsx's touch-controls test (coarse pointer, touch points, or a viewport under 900 px);
// the panel widens a little so the three 44 px buttons and the race position still fit.
const MINIMAP_TOUCH_BUTTON = 'any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11 max-[899px]:min-h-11 max-[899px]:min-w-11';
const MINIMAP_TOUCH_GAP = 'any-pointer-coarse:gap-0 max-[899px]:gap-0';
const MINIMAP_TOUCH_PANEL = 'any-pointer-coarse:w-[224px] max-[899px]:w-[224px]';

export const MinimapOverlay: React.FC<MinimapOverlayProps> = ({
  telemetry,
  trialMode = 'pre-race',
  rivals = [],
  trainPos = null,
  piperPos = null,
  waitingPassengers = [],
  passengerTarget = null,
  errandTarget = null,
  hasStartedOnce = false,
  showMapWidget = true,
  onOpenFullMap,
  objectiveSlot,
}) => {
  const [compactViewport, setCompactViewport] = useState(isCompactViewport);
  const [compactLandscape, setCompactLandscape] = useState(isCompactLandscapeViewport);
  const [closed, setClosed] = useState(isCompactViewport);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const onResize = () => {
      const compact = isCompactViewport();
      setCompactViewport(compact);
      setCompactLandscape(isCompactLandscapeViewport());
      if (compact) {
        setClosed(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.code === 'Tab') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!e.repeat && e.code === 'KeyM') {
        if (onOpenFullMap) {
          onOpenFullMap();
        } else {
          setClosed((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onOpenFullMap]);

  if (!showMapWidget && !objectiveSlot) return null;

  const px = telemetry.x;
  const pz = telemetry.z;

  let closestName = '';
  let closestDist = Infinity;
  for (const b of OAMARU_HISTORICAL_BUILDINGS) {
    const d = Math.hypot(b.x - px, b.z - pz);
    if (d < closestDist) {
      closestDist = d;
      closestName = b.name;
    }
  }

  const errandDist = errandTarget ? Math.round(Math.hypot(errandTarget.x - px, errandTarget.z - pz)) : null;

  let nearestHail: WaitingMapPoint | null = null;
  let nearestHailDist = Infinity;
  for (const wp of waitingPassengers) {
    const d = Math.hypot(wp.x - px, wp.z - pz);
    if (d < nearestHailDist) {
      nearestHailDist = d;
      nearestHail = wp;
    }
  }

  const compassDir = (tx: number, tz: number) => {
    const dx = tx - px;
    const dz = tz - pz;
    const angle = Math.atan2(dx, -dz);
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const idx = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
    return dirs[idx];
  };

  const nextCp = CIRCUIT_CHECKPOINTS[telemetry.nextSector] ?? CIRCUIT_CHECKPOINTS[0];
  const activeCompassTarget: CompassNavTarget | null = errandTarget
    ? {
        x: errandTarget.x,
        z: errandTarget.z,
        color: errandTarget.isDropoff ? '#f2b950' : '#5ecb8b',
        kind: 'errand',
      }
    : passengerTarget
      ? {
          x: passengerTarget.x,
          z: passengerTarget.z,
          color: '#5ec2e6',
          kind: 'passenger',
        }
      : trialMode === 'race'
        ? {
            x: nextCp.x,
            z: nextCp.z,
            color: '#73c991',
            kind: 'race',
          }
        : null;

  const usePhoneCompass = showMapWidget && compactViewport && closed;

  return (
    <div
      className={`pointer-events-none fixed top-[max(12px,env(safe-area-inset-top))] right-[max(12px,env(safe-area-inset-right))] sm:top-[max(16px,env(safe-area-inset-top))] sm:right-[max(16px,env(safe-area-inset-right))] z-[34] flex ${
        usePhoneCompass && compactLandscape
          ? 'flex-row-reverse items-start gap-2'
          : 'flex-col items-end gap-2'
      }`}
    >
      {showMapWidget &&
        (closed ? (
          compactViewport ? (
            <PhoneCompassMinimap
              telemetry={telemetry}
              trialMode={trialMode}
              activeTarget={activeCompassTarget}
              onOpenFullMap={() => (onOpenFullMap ? onOpenFullMap() : setClosed(false))}
            />
          ) : (
            <button
              type="button"
              data-testid="minimap-open-button"
              onClick={() => (onOpenFullMap ? onOpenFullMap() : setClosed(false))}
              aria-label="Open circuit map"
              title="Open 1914 Circuit Map (M)"
              className="pointer-events-auto flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#161411]/92 px-3 py-1.5 text-xs font-medium text-[#F4EFE6] shadow-lg hover:bg-[#23201b] transition-colors cursor-pointer whitespace-nowrap"
            >
              <MapIcon className="h-3.5 w-3.5 text-[#E8C073]" />
              <span className="hidden sm:inline">Circuit Map</span>
              <span className="sm:hidden">Map</span>
            </button>
          )
        ) : (
          <aside
            data-testid="minimap-panel"
            aria-label="Oamaru Victorian Circuit Minimap"
            className={`pointer-events-auto w-[196px] ${MINIMAP_TOUCH_PANEL} rounded-xl border border-white/15 bg-[#161411]/92 p-2 shadow-xl`}
          >
            <div className="mb-1.5 flex items-center justify-between gap-1 text-[11px] text-[#CFC5B4]">
              <span className="min-w-0 font-medium text-[#F4EFE6] truncate">1914 Map</span>
              <div className={`flex shrink-0 items-center gap-1 ${MINIMAP_TOUCH_GAP}`}>
                {trialMode === 'race' && (
                  <span className="font-mono-tabular text-[10px] text-[#E8C073]">
                    P{telemetry.racePosition}/{telemetry.raceTotalEntrants}·L{telemetry.lapCount}
                  </span>
                )}
                {onOpenFullMap && (
                  <button
                    type="button"
                    onClick={onOpenFullMap}
                    aria-label="Open full Map & Journal"
                    title="Open Map & Journal (M)"
                    className={`flex items-center justify-center rounded p-1 text-[#CFC5B4] hover:bg-white/10 hover:text-white transition-colors cursor-pointer ${MINIMAP_TOUCH_BUTTON}`}
                  >
                    <Maximize2 className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCollapsed((prev) => !prev)}
                  aria-label={collapsed ? 'Expand circuit map' : 'Collapse circuit map'}
                  title={collapsed ? 'Expand map' : 'Collapse map'}
                  className={`flex items-center justify-center rounded p-1 text-[#9E9280] hover:bg-white/10 hover:text-white transition-colors cursor-pointer ${MINIMAP_TOUCH_BUTTON}`}
                >
                  {collapsed ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setClosed(true)}
                  aria-label="Close circuit map"
                  title="Hide minimap"
                  className={`flex items-center justify-center rounded p-1 text-[#9E9280] hover:bg-white/10 hover:text-white transition-colors cursor-pointer ${MINIMAP_TOUCH_BUTTON}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {!collapsed && (
              <>
                <div className="relative overflow-hidden rounded-lg border border-white/10 bg-[#23211d]">
                  <CircuitMapSvg
                    telemetry={telemetry}
                    trialMode={trialMode}
                    rivals={rivals}
                    trainPos={trainPos}
                    piperPos={piperPos}
                    waitingPassengers={waitingPassengers}
                    passengerTarget={passengerTarget}
                    errandTarget={errandTarget}
                    hasStartedOnce={hasStartedOnce}
                  />
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#B7AB98]">
                  <span className="truncate pr-2">
                    {errandTarget
                      ? `${errandTarget.isDropoff ? 'Dropoff' : 'Pickup'}: ${errandTarget.label}`
                      : passengerTarget
                        ? `Drop: ${passengerTarget.label}`
                        : nearestHail
                          ? `Hail: ${nearestHail.name}`
                          : closestName}
                  </span>
                  <span className="font-mono-tabular shrink-0 text-[#9E9280]">
                    {errandDist !== null
                      ? `${errandDist}m`
                      : passengerTarget
                        ? `${Math.round(Math.hypot(passengerTarget.x - px, passengerTarget.z - pz))}m ${compassDir(
                            passengerTarget.x,
                            passengerTarget.z
                          )}`
                        : nearestHail
                          ? `${Math.round(nearestHailDist)}m ${compassDir(nearestHail.x, nearestHail.z)}`
                          : `${Math.round(closestDist)}m`}
                  </span>
                </div>
              </>
            )}
          </aside>
        ))}

      {objectiveSlot}
    </div>
  );
};
