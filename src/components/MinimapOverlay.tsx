import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Map as MapIcon, Maximize2, X } from 'lucide-react';
import { OAMARU_HISTORICAL_BUILDINGS } from '../sim/historicalBuildings';
import { WaitingMapPoint } from '../sim/passengers';
import { CIRCUIT_CHECKPOINTS, CIRCUIT_LOOP_POINTS, SIDE_STREET_BLOCKADES } from '../sim/terrain';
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
        x={toMapX(-112)}
        y={toMapY(-7.2)}
        width={216 * scalePx}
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
        x={toMapX(-111.5)}
        y={toMapY(-105)}
        width={15 * scalePx}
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
      <rect
        x={toMapX(12)}
        y={toMapY(-61.5)}
        width={74 * scalePx}
        height={16.5 * scalePx}
        fill="#4d3d2d"
      />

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

      {/* Historical Whitestone Buildings */}
      {nearbyBuildings.map((b) => {
        const bx = toMapX(b.x);
        const by = toMapY(b.z);
        const bw = 14;
        const bh = 14;
        const isNearest = b.name === closestName && closestDist < 42;
        return (
          <g key={b.id}>
            <rect
              x={bx - bw * 0.5}
              y={by - bh * 0.5}
              width={bw}
              height={bh}
              rx={1.5}
              fill={isNearest ? '#e6c278' : '#cfc2a6'}
              stroke="#3b3328"
              strokeWidth={1}
            />
            <text
              x={bx}
              y={by + bh * 0.5 + 7.5}
              textAnchor="middle"
              fontSize="7"
              fontWeight={isNearest ? '600' : '400'}
              fill={isNearest ? '#f4d58d' : '#c7bba7'}
            >
              {b.name.split(' ')[0]}
            </text>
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
              : rv.category === 'animal'
                ? '#7ad696'
                : '#b94d44';
        const radius =
          rv.category === 'van'
            ? 3.8
            : rv.category === 'car' || !rv.category
              ? 3.4
              : rv.category === 'bicycle'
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
    </svg>
  );
};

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
  const [closed, setClosed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [collapsed, setCollapsed] = useState(false);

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

  return (
    <div className="pointer-events-none fixed top-3 right-3 sm:top-4 sm:right-4 z-[34] flex flex-col items-end gap-2">
      {showMapWidget &&
        (closed ? (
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
        ) : (
          <aside
            data-testid="minimap-panel"
            aria-label="Oamaru Victorian Circuit Minimap"
            className="pointer-events-auto w-[196px] rounded-xl border border-white/15 bg-[#161411]/92 p-2 shadow-xl"
          >
            <div className="mb-1.5 flex items-center justify-between gap-1 text-[11px] text-[#CFC5B4]">
              <span className="font-medium text-[#F4EFE6] truncate">1914 Map</span>
              <div className="flex items-center gap-1">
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
                    className="flex items-center justify-center rounded p-1 text-[#CFC5B4] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  >
                    <Maximize2 className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCollapsed((prev) => !prev)}
                  aria-label={collapsed ? 'Expand circuit map' : 'Collapse circuit map'}
                  title={collapsed ? 'Expand map' : 'Collapse map'}
                  className="flex items-center justify-center rounded p-1 text-[#9E9280] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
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
                  className="flex items-center justify-center rounded p-1 text-[#9E9280] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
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
