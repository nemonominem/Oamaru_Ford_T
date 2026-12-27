// The one material of every door and window (U-041). A wall stays solid: over each opening lies one rectangle, two triangles, and this
// shader follows the line of sight through it, past the surround, the thickness of the wall, the joinery and the glass, into a room
// ("interior mapping"). So the inside has depth, shifts as the car passes and costs no draw call of its own. Compared with real rooms
// in holes in the walls and with painted panes in docs/TECHNICAL.md §4.6.
//
// What it reads: a table with one line for each opening (openings.ts) and one for each kind of room (roomKinds.ts), and the pictures
// (roomPictures.ts). Lengths are metres in the wall's own frame: x to the right, y up from the opening's middle, z into the house.
import * as THREE from 'three';
import { INTERIOR, PALETTE } from './palette';
import { PICTURE_IDS, PICTURE_PX, createRoomPictures, pictureOf, type PictureId } from './roomPictures';
import { ROOMS, ROOM_KINDS } from '../roomKinds';
import { JOINERY, KINDS, LIT_SHARE, trimOf, type Opening } from '../openings';

/** Texels a line of the table takes, and how many lines lie side by side in its texture. */
const TEXELS = 8;
const LINES_ACROSS = 32;

const layerOf = (id: PictureId | undefined): number => (id ? PICTURE_IDS.indexOf(id) : -1);

function roomLine(kind: (typeof ROOM_KINDS)[number]): number[] {
  const r = ROOMS[kind];
  const sizeOf = (id: PictureId | undefined) => (id ? pictureOf(id) : { w: 1, h: 0 });
  const [row, show] = [sizeOf(r.row?.what), sizeOf(r.show)];
  return [
    r.depthM, layerOf(r.floor), layerOf(r.wall), layerOf(r.back),
    pictureOf(r.back).w, pictureOf(r.floor).w, pictureOf(r.wall).w, layerOf(r.show),
    r.block?.atM ?? 0, r.block?.deepM ?? 0, r.block?.highM ?? 0, layerOf(r.block?.front),
    r.row?.atM ?? 0, r.row?.onM ?? 0, layerOf(r.row?.what), row.w,
    row.h, r.lamp.highM, r.lamp.everyM, r.lamp.bright,
    r.fire ?? 0, r.lamp.electric ? 1 : 0, show.w, show.h,
    0, 0, 0, 0, 0, 0, 0, 0,
  ];
}

const CURTAIN = { none: 0, lace: 1, blind: 2 } as const;
/** An opening's line, seen from its own middle. `red`: dark red joinery on the shop front, else dark green (H-031). */
export function openingLine(o: Opening, red: boolean): number[] {
  const k = KINDS[o.kind];
  const t = trimOf(o);
  const mid = (o.y0 + o.y1) / 2;
  return [
    o.w / 2, (o.y1 - o.y0) / 2, k.revealM + t.proudM, o.rise,
    o.box.u0 - o.u, o.box.u1 - o.u, o.box.y0 - mid, o.box.y1 - mid,
    ROOM_KINDS.indexOf(o.room), JOINERY[k.joinery], o.open, o.origin - o.u,
    CURTAIN[o.curtain], o.drop, o.lamp < LIT_SHARE ? 1 : 0, o.shaded ? 1 : 0,
    t.jambM, t.proudM, t.timber ? 1 : 0, red ? 1 : 0,
    (Math.abs(Math.sin(o.u * 12.9898 + o.y0 * 78.233 + o.frame.x * 3.7 + o.frame.z * 5.1)) * 43758.5453) % 1, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0,
  ];
}

/** Collects the lines while the town is built; `finish()` hands them to the graphics card. */
export class OpeningsTable {
  private readonly lines: number[][] = ROOM_KINDS.map(roomLine);
  readonly texture = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  add(o: Opening, red: boolean): number {
    return this.lines.push(openingLine(o, red)) - 1;
  }
  get count(): number {
    return this.lines.length - ROOM_KINDS.length;
  }
  finish(): void {
    const [w, h] = [TEXELS * LINES_ACROSS, Math.ceil(this.lines.length / LINES_ACROSS)];
    const data = new Float32Array(w * h * 4);
    this.lines.forEach((l, i) => data.set(l, (Math.floor(i / LINES_ACROSS) * w + (i % LINES_ACROSS) * TEXELS) * 4));
    this.texture.image = { data, width: w, height: h };
    this.texture.name = 'openings-table';
    this.texture.needsUpdate = true;
  }
}

const VERTEX_HEAD = /* glsl */ `#include <common>
attribute float opening;
flat varying float vOpening;
varying vec2 vOpeningAt;
varying vec3 vSight;
flat varying vec3 vWallOut;`;
const VERTEX_BODY = /* glsl */ `#include <begin_vertex>
{
  vOpening = opening;
  vOpeningAt = uv;
  vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  vec3 to = position - eye;
  vec3 along = vec3(normal.z, 0.0, -normal.x); // up x out
  vSight = vec3(dot(to, along), to.y, -dot(to, normal));
  vWallOut = normalize(mat3(modelMatrix) * normal);
}`;

const FRAGMENT_HEAD = /* glsl */ `#include <common>
flat varying float vOpening;
varying vec2 vOpeningAt;
varying vec3 vSight;
flat varying vec3 vWallOut;
uniform highp sampler2D uTable;
uniform highp sampler2DArray uPictures;
uniform vec3 uDay;      // light of the sky in the street
uniform vec3 uSunLight; // light of the sun, 0 when it does not shine
uniform vec3 uToSun;
uniform vec3 uSkyShown; // what the glass mirrors
uniform float uLamps;   // 0 by day, 1 when the lamps burn
uniform vec3 uGas;
uniform vec3 uElectric;
uniform vec3 uStone;
uniform vec3 uGreen;
uniform vec3 uRed;
uniform vec3 uCeiling;
uniform vec3 uBoards;
uniform vec3 uCurtain;
uniform vec3 uIron;

vec4 opLine(float line, int part) {
  int i = int(line + 0.5);
  return texelFetch(uTable, ivec2((i % ${LINES_ACROSS}) * ${TEXELS} + part, i / ${LINES_ACROSS}), 0);
}
float opPix; // metres one pixel covers at one metre
vec4 opPicture(float layer, vec2 m, vec2 size, float far) {
  float lod = log2(max(opPix * far * ${PICTURE_PX}.0 / size.x, 1.0)) - 0.35;
  return textureLod(uPictures, vec3(m / size, layer), max(lod, 0.0));
}
/** Middle (height) and radius of the arch that rises 'arch' over an opening of half size h. */
vec2 opArch(vec2 h, float arch) { float r = (h.x * h.x + arch * arch) / (2.0 * arch); return vec2(h.y - r, r); }
/** How far q lies inside an opening of half size h; arch > 0: under an arch of that rise. */
float opInside(vec2 q, vec2 h, float arch) {
  float side = h.x - abs(q.x);
  float top = h.y - q.y;
  if (arch > 0.01 && q.y > h.y - arch) { vec2 c = opArch(h, arch); side = c.y - length(vec2(q.x, q.y - c.x)); top = side; }
  return min(min(side, top), q.y + h.y);
}
float opBar(float x, float at, float halfWide, float aa) { return 1.0 - smoothstep(halfWide - aa, halfWide + aa, abs(x - at)); }

struct OpRoom { vec4 a, b, c, d, e, f; vec4 box; vec2 h; float setBack, arch, origin, shaded, lit, leaf, leafTop; vec3 leafPaint; };

/** Light on a point of the room (z from the street side of the opening) that looks along n. */
vec3 opLight(OpRoom r, vec3 p, vec3 n, vec3 sun) {
  float area = 4.0 * r.h.x * r.h.y;
  vec3 toDoor = vec3(-p.x, -p.y, r.setBack - p.z);
  float d2 = dot(toDoor, toDoor);
  float falls = 0.4 + 0.6 * max(dot(n, toDoor) / sqrt(d2 + 0.01), 0.0);
  vec3 light = uDay * (0.12 + 0.95 * falls * area / (area + 1.15 * d2)) * mix(1.0, 0.6, r.shaded);
  if (r.shaded < 0.5 && sun.z > 0.06) {
    vec2 at = p.xy + sun.xy / sun.z * p.z;
    float open = smoothstep(-0.02, 0.05, opInside(at, r.h, r.arch));
    light += uSunLight * open * max(dot(n, vec3(sun.xy, -sun.z)), 0.0) * 0.8;
  }
  float every = r.e.z;
  vec3 lamp = vec3(r.box.x + every * (floor((clamp(p.x, r.box.x + 0.05, r.box.y - 0.05) - r.box.x) / every) + 0.5), r.box.z + r.e.y, r.setBack + min(2.1, r.a.x * 0.5));
  vec3 toLamp = lamp - p;
  float l2 = dot(toLamp, toLamp);
  light += mix(uGas, uElectric, r.f.y) * uLamps * r.lit * r.e.w * (0.3 + 0.7 * max(dot(n, toLamp) / sqrt(l2 + 0.01), 0.0)) * 3.4 / (1.0 + l2 * 0.3);
  if (r.f.x > 0.0) {
    vec3 toFire = vec3(r.origin + 1.7, r.box.z + 1.0, r.setBack + r.a.x - 0.5) - p;
    light += vec3(1.0, 0.36, 0.1) * r.f.x * 0.5 / (0.5 + dot(toFire, toFire));
  }
  // Corners keep their own dusk.
  vec3 lo = vec3(p.x - r.box.x, p.y - r.box.z, r.setBack + r.a.x - p.z);
  vec3 hi = vec3(r.box.y - p.x, r.box.w - p.y, 9.0);
  vec3 near = min(lo, hi) + abs(n) * 9.0;
  return light * mix(0.62, 1.0, smoothstep(0.0, 0.7, min(near.x, min(near.y, near.z))));
}

/** What is seen from the point 'from' (z = 0 at the front of the surround) along the sight d. */
vec3 opLookIn(OpRoom r, vec2 from, vec3 d, vec3 sun) {
  float back = r.setBack + r.a.x;
  float floorY = r.box.z;
  float t = back / d.z;
  int hit = 0;
  float s = ((d.x > 0.0 ? r.box.y : r.box.x) - from.x) / d.x;
  if (s < t) { t = s; hit = 1; }
  s = ((d.y > 0.0 ? r.box.w : floorY) - from.y) / d.y;
  if (s < t) { t = s; hit = d.y > 0.0 ? 2 : 3; }
  if (r.c.z > 0.0) {
    float front = (r.setBack + r.c.x) / d.z;
    if (front < t && from.y + d.y * front < floorY + r.c.z) { t = front; hit = 4; }
    float top = (floorY + r.c.z - from.y) / d.y;
    float z = d.z * top - r.setBack;
    if (d.y < 0.0 && top < t && z > r.c.x && z < r.c.x + r.c.y) { t = top; hit = 5; }
  }
  vec3 p = vec3(from, 0.0) + d * t;
  float run = p.x - r.origin;
  vec3 colour, n;
  if (hit == 0) { colour = opPicture(r.a.w, vec2(run, p.y - floorY), vec2(r.b.x, 4.0), t / d.z).rgb; n = vec3(0.0, 0.0, -1.0); }
  else if (hit == 1) { colour = opPicture(r.a.z, vec2(p.z, p.y - floorY), vec2(r.b.z, 4.0), t / max(abs(d.x), 0.15)).rgb; n = vec3(-sign(d.x), 0.0, 0.0); }
  else if (hit == 2) { colour = uCeiling; n = vec3(0.0, -1.0, 0.0); }
  else if (hit == 3) { colour = opPicture(r.a.y, vec2(run, fract(p.z / r.b.y) * r.b.y), vec2(r.b.y), t / max(abs(d.y), 0.1)).rgb; n = vec3(0.0, 1.0, 0.0); }
  else if (hit == 4) { colour = opPicture(r.c.w, vec2(run, p.y - floorY), vec2(2.0, r.c.z), t / d.z).rgb; n = vec3(0.0, 0.0, -1.0); }
  else { colour = uBoards; n = vec3(0.0, 1.0, 0.0); }
  // The leaves of a street door, folded back into the room.
  if (r.leaf > 0.5) for (float s = -1.0; s < 2.0; s += 2.0) {
    float at = (s * (r.h.x - 0.575 * r.setBack) - from.x) / (d.x - s * 0.575 * d.z);
    vec3 q = vec3(from, 0.0) + d * at;
    float along = (q.z - r.setBack) / 0.867;
    float up = q.y + r.h.y;
    if (at > 0.0 && at < t && along > 0.0 && along < r.h.x && up > 0.02 && up < r.leafTop) {
      t = at; hit = 6; p = q;
      n = vec3(-s * 0.867, 0.0, 0.5);
      if (dot(n, d) > 0.0) n = -n;
      float aa = opPix * at * 1.5;
      if (r.leaf < 1.5) {
        colour = r.leafPaint * (1.0 - 0.45 * opBar(mod(along + 0.0775, 0.155), 0.0775, 0.006, aa));
        colour *= 1.0 + 0.3 * max(max(opBar(up, 0.4, 0.09, aa), opBar(up, r.leafTop - 0.4, 0.09, aa)), opBar(up, r.leafTop * 0.5, 0.09, aa));
      } else {
        vec2 c = vec2(abs(along - 0.5 * r.h.x) - 0.27, abs(up - (up < 1.15 ? 0.62 : 0.5 * (r.leafTop + 1.2))) - (up < 1.15 ? 0.4 : 0.5 * (r.leafTop - 1.55)));
        float edge = max(abs(c.x) - 0.17, c.y);
        colour = r.leafPaint * mix(1.0, 0.8, smoothstep(aa, -aa, edge)) * (1.0 - 0.5 * opBar(edge, 0.0, 0.014, aa)) * (1.0 + 0.45 * opBar(edge, -0.03, 0.01, aa));
      }
    }
  }
  // What stands on the floor darkens it at its foot.
  if (hit == 3 && r.d.z >= 0.0 && r.d.y < 0.01) {
    float off = abs(p.z - r.setBack - r.d.x - 0.06);
    if (off < 0.34) colour *= 1.0 - 0.6 * smoothstep(0.34, 0.04, off) * opPicture(r.d.z, vec2(run, 0.06), vec2(r.d.w, r.e.x), t * 6.0).a;
  }
  vec3 seen = colour * opLight(r, p, n, sun);
  if (r.f.x > 0.0 && hit == 0) seen += colour * smoothstep(0.25, 0.5, colour.r - colour.b) * 2.6 * r.f.x;
  // What stands free before that.
  if (r.d.z >= 0.0) {
    float at = (r.setBack + r.d.x) / d.z;
    vec3 q = vec3(from, 0.0) + d * at;
    float up = q.y - floorY - r.d.y;
    if (at < t && up > 0.0 && up < r.e.x) {
      vec4 thing = opPicture(r.d.z, vec2(q.x - r.origin, up), vec2(r.d.w, r.e.x), at / d.z);
      seen = mix(seen, thing.rgb / max(thing.a, 0.05) * opLight(r, q, vec3(0.0, 0.0, -1.0), sun), smoothstep(0.35, 0.65, thing.a));
    }
  }
  // The lamp itself.
  float every = r.e.z;
  vec3 globe = vec3(r.box.x + every * (floor((from.x + d.x * 2.0 / d.z - r.box.x) / every) + 0.5), floorY + r.e.y, r.setBack + min(2.1, r.a.x * 0.5));
  float at = globe.z / d.z;
  if (at < t) {
    // A pipe from the ceiling that parts into a harp round the burner; an opal glass on it, open at the top, and the flame in it.
    vec2 q = from + d.xy * at - globe.xy;
    float aa = 0.004 + 0.0012 * at;
    float iron = max((1.0 - smoothstep(0.011, 0.011 + aa, abs(q.x))) * step(0.38, q.y), 1.0 - smoothstep(0.009, 0.009 + aa, abs(length(vec2(q.x * 1.35, q.y - 0.16)) - 0.22)));
    iron = max(iron, (1.0 - smoothstep(0.012, 0.012 + aa, abs(q.x))) * step(-0.07, q.y) * step(q.y, 0.03));
    float shade = smoothstep(-aa, aa, 0.045 + 0.55 * sqrt(max(q.y, 0.0) * 0.12) - abs(q.x)) * smoothstep(-aa, aa, q.y) * smoothstep(-aa, aa, 0.12 - q.y);
    float burn = uLamps * r.lit;
    vec3 flame = mix(uGas, uElectric, r.f.y) * burn;
    seen = mix(seen, uIron * (uDay * 0.6 + flame * 0.3), iron * min(1.0, 0.03 / aa) * 0.9);
    seen = mix(seen, uCurtain * (uDay * 0.55 + 0.02) + flame * 1.3, shade);
    float off = length(q - vec2(0.0, 0.1));
    seen += flame * (smoothstep(0.06, 0.02, off) * 1.8 + 0.35 * exp(-off * 6.0));
  }
  return seen;
}`;

const FRAGMENT_BODY = /* glsl */ `#include <map_fragment>
vec3 opNormal = vWallOut;
vec3 opGlow = vec3(0.0);   // what comes from behind: light already worked out
float opSolid = 1.0;       // 1 where stone or timber takes the light of the street
float opSun = 1.0;         // how much of the sun's light reaches it
float opSky = 1.0;
float opRough = 0.85;
{
  vec4 o0 = opLine(vOpening, 0), o1 = opLine(vOpening, 1), o2 = opLine(vOpening, 2), o3 = opLine(vOpening, 3), o4 = opLine(vOpening, 4), o5 = opLine(vOpening, 5);
  vec2 h = o0.xy;
  vec3 d = normalize(vSight);
  opPix = length(fwidth(d)) * 0.7;
  float dist = length(vSight);
  float px = opPix * dist;
  d.z = max(d.z, 0.02);
  vec3 along = vec3(vWallOut.z, 0.0, -vWallOut.x);
  vec3 sun = vec3(dot(uToSun, along), uToSun.y, dot(uToSun, vWallOut));
  vec2 p = vOpeningAt;
  float arch = o0.w;
  vec2 outer = h + vec2(o4.x);
  // The surround stands on the sill or the ground, not under it.
  float inside = opInside(p, h, arch);
  // The surround's outer edge turns round the same middle as the arch.
  vec2 turn = arch > 0.01 ? opArch(h, arch) + vec2(0.0, o4.x) : vec2(0.0);
  float archOut = arch > 0.01 ? outer.y - turn.x - sqrt(max(turn.y * turn.y - outer.x * outer.x, 0.0)) : 0.0;
  float rim = min(opInside(p, outer, archOut), p.y + h.y);
  vec3 surround = o4.z > 0.5 ? (o4.w > 0.5 ? uRed : uGreen) : uStone;
  vec3 joinery = surround;
  if (inside < 0.0) {
    if (rim >= 0.0) {
      // The face of the surround, with a sunk line round the opening.
      float line = opBar(-inside, 0.055, 0.007, px);
      diffuseColor.rgb = surround * (1.0 - 0.28 * line);
    } else {
      vec2 q = p + d.xy / d.z * o4.y;
      if (min(opInside(q, outer, archOut), q.y + h.y) < 0.0 || q.y < -h.y) discard;
      // Its outer side.
      vec2 out2 = arch > 0.01 && q.y > outer.y - archOut ? normalize(vec2(q.x, q.y - turn.x)) : (abs(p.x) > outer.x ? vec2(sign(p.x), 0.0) : vec2(0.0, 1.0));
      opNormal = normalize(along * out2.x + vec3(0.0, out2.y, 0.0));
      diffuseColor.rgb = surround * 0.92;
    }
  } else {
    vec2 q = p + d.xy / d.z * o0.z;
    float within = opInside(q, h, arch);
    if (within < 0.0) {
      // The thickness of the wall.
      float ts = d.x != 0.0 ? (sign(d.x) * h.x - p.x) / d.x : 1e3;
      float tv = d.y != 0.0 ? (sign(d.y) * h.y - p.y) / d.y : 1e3;
      vec2 n2 = ts < tv ? vec2(-sign(d.x), 0.0) : vec2(0.0, -sign(d.y));
      float deep = min(ts, tv) * d.z;
      vec2 at = p + d.xy * min(ts, tv);
      if (arch > 0.01 && at.y > h.y - arch) {
        float a = 0.0, b = o0.z;
        for (int i = 0; i < 6; i++) { float m = 0.5 * (a + b); if (opInside(p + d.xy / d.z * m, h, arch) > 0.0) a = m; else b = m; }
        deep = a;
        at = p + d.xy / d.z * a;
        n2 = -normalize(vec2(at.x, at.y - opArch(h, arch).x));
      }
      opNormal = normalize(along * n2.x + vec3(0.0, n2.y, 0.0));
      diffuseColor.rgb = surround;
      opSky = mix(0.9, 0.45, deep / o0.z) * (n2.y < -0.5 ? 0.7 : 1.0);
      vec2 past = at + sun.xy / max(sun.z, 0.02) * deep + n2 * 0.01;
      opSun = sun.z > 0.0 ? smoothstep(-0.01, 0.02, opInside(past, h, arch)) : 0.0;
    } else {
      // The joinery at the back of the reveal.
      float kind = o2.y;
      float open = o2.z;
      float aa = px * 0.8;
      // Seen at a slant a pixel spans more of the wall from side to side than up and down.
      float ax = aa * min(length(d.xz) / d.z, 12.0);
      float ae = h.x - abs(q.x) < h.y - abs(q.y) ? ax : aa;
      float wood = 0.0;
      float glass = 1.0;
      vec3 paint = uGreen;
      if (kind < 0.5) {
        glass = 0.0;
        if (kind > 0.1) {
          // A closed pair: three framed panels in each leaf, the upper ones round at the top.
          float across = q.x / h.x;
          float up = (q.y + h.y) / (2.0 * h.y);
          vec2 pane = up < 0.29 ? vec2(0.15, 0.08) : up < 0.7 ? vec2(0.49, 0.15) : vec2(0.86, 0.09);
          vec2 c = vec2((abs(abs(across) - 0.5) - 0.27) * h.x, (abs(up - pane.x) - pane.y) * 2.0 * h.y);
          if (up > 0.8) c.y += 0.9 * (abs(across) - 0.5) * (abs(across) - 0.5) * h.x;
          float edge = max(c.x, c.y);
          paint = (o4.w > 0.5 ? uRed : uGreen) * mix(1.0, 0.85, smoothstep(aa, -aa, edge)) * (1.0 - 0.55 * opBar(edge, 0.0, 0.016, aa)) * (1.0 + 0.5 * opBar(edge, -0.05, 0.016, aa)) * (1.0 - 0.6 * opBar(q.x, 0.0, 0.007, ax));
          wood = 1.0;
        } else if (open > 1.5) {
          // A panelled pair opens under a fanlight of three panes.
          float sill = h.y - 0.68;
          wood = max(1.0 - smoothstep(0.05 - ae, 0.05 + ae, min(h.x - abs(q.x), h.y - q.y)), opBar(q.y, sill, 0.05, aa));
          wood = max(wood, step(sill, q.y) * opBar(abs(q.x), h.x / 3.0, 0.014, ax));
          paint = o4.w > 0.5 ? uRed : uGreen;
          glass = step(sill, q.y);
        }
      }
      else if (kind < 1.5) {
        // Two sashes of two panes, dark red in a dark green frame (H-031). A raised lower sash leaves the bottom open.
        float frame = 1.0 - smoothstep(0.05 - ae, 0.05 + ae, within);
        float lift = open * h.y;
        float whole = step(kind, 1.3);  // fixed lights: the frame alone, their bars come with the front
        float meet = opBar(q.y, 0.0, 0.026, aa) * whole;
        float stile = (1.0 - smoothstep(0.1 - ae, 0.1 + ae, within)) * whole;
        float mid = opBar(q.x, 0.0, 0.013, ax) * step(kind, 1.1);  // a plate sash has no bar
        float gap = open > 0.0 ? 1.0 - smoothstep(-aa, aa, q.y - (-h.y + 0.05 + lift)) : 0.0;
        float rail = open > 0.0 ? max(opBar(q.y, -h.y + 0.09 + lift, 0.042, aa), opBar(q.y, lift, 0.026, aa)) : 0.0;
        float sash = max(max(meet, stile), max(mid, rail)) * (1.0 - gap);
        paint = mix(uRed, uGreen, frame);
        wood = max(sash, frame);
        glass = 1.0 - gap;
      } else if (kind < 2.5) {
        // A shop window: tall panes under a row of small lights.
        float frame = 1.0 - smoothstep(0.045 - ae, 0.045 + ae, within);
        float panes = max(1.0, floor(h.x * 2.0 / 1.1 + 0.5));
        float each = h.x * 2.0 / panes;
        float over = step(h.y - 0.52, q.y);
        float x = q.x + h.x;
        wood = max(frame, opBar(q.y, h.y - 0.52, 0.03, aa));
        wood = max(wood, opBar(mod(x + each * 0.5, each), each * 0.5, 0.02, ax));
        wood = max(wood, over * opBar(mod(x + each / 6.0, each / 3.0), each / 6.0, 0.011, ax));
        paint = surround;
      } else if (kind < 3.5) {
        // A store's fixed window: small panes in a stout frame.
        float frame = 1.0 - smoothstep(0.075 - ae, 0.075 + ae, within);
        float ex = h.x * 2.0 / 5.0;
        wood = max(frame, max(opBar(mod(q.x + h.x + ex * 0.5, ex), ex * 0.5, 0.014, ax), opBar(mod(q.y + h.y + 0.23, 0.46), 0.23, 0.014, aa)));
        wood = max(wood, opBar(q.y, h.y - h.x, 0.04, aa));
      } else if (kind < 4.5) {
        // Loading doors: a boarded pair, or standing open.
        glass = 0.0;
        float leaf = open > 0.5 ? smoothstep(h.x - 0.2 - ax, h.x - 0.2 + ax, abs(q.x)) : 1.0;
        float seam = max(opBar(mod(q.x + 0.075, 0.15), 0.075, 0.005, ax), opBar(q.x, 0.0, 0.01, ax));
        float ledge = max(opBar(q.y, -h.y + 0.35, 0.09, aa), opBar(q.y, h.y - 0.4, 0.09, aa));
        paint = uRed * (1.0 - 0.45 * seam) * (1.0 + 0.25 * ledge);
        wood = leaf;
      } else if (kind < 5.5) {
        float frame = 1.0 - smoothstep(0.06 - ae, 0.06 + ae, within);
        float bars = max(opBar(mod(q.x + h.x, 0.13), 0.065, 0.011, ax), opBar(q.y, 0.0, 0.016, aa));
        paint = mix(uIron, uGreen, frame);
        wood = max(frame, bars);
      } else {
        // A shop's door stands open under its fanlight.
        float frame = 1.0 - smoothstep(0.045 - ae, 0.045 + ae, min(h.x - abs(q.x), h.y - q.y));
        wood = max(frame, opBar(q.y, h.y - 0.42, 0.03, aa));
        glass = step(h.y - 0.42, q.y);
        paint = surround;
      }
      vec2 past = q + sun.xy / max(sun.z, 0.02) * o0.z;
      opSun = sun.z > 0.0 ? smoothstep(-0.015, 0.03, opInside(past, h, arch)) : 0.0;
      opSky = 0.75;
      opRough = 0.6;
      vec3 seen = vec3(0.0);
      if (wood < 0.99) {
        OpRoom r;
        r.a = opLine(o2.x, 0); r.b = opLine(o2.x, 1); r.c = opLine(o2.x, 2); r.d = opLine(o2.x, 3); r.e = opLine(o2.x, 4); r.f = opLine(o2.x, 5);
        r.box = o1; r.h = h; r.setBack = o0.z; r.arch = arch; r.origin = o2.w; r.shaded = o3.w; r.lit = o3.z;
        r.leaf = kind < 0.5 ? open : 0.0; r.leafTop = 2.0 * h.y - (open > 1.5 ? 0.7 : 0.04); r.leafPaint = o4.w > 0.5 ? uRed : uGreen;
        seen = opLookIn(r, p, d, sun);
        if (r.b.w >= 0.0 && kind > 1.5 && kind < 2.5) {
          // The goods in the window, on its own floor.
          vec2 s = p + d.xy / d.z * (o0.z + 0.42);
          float up = s.y + h.y;
          float deck = (-h.y - p.y) / d.y;
          if (d.y < 0.0 && deck * d.z > o0.z && deck * d.z < o0.z + 0.85 && up < 0.0) seen = uBoards * opLight(r, vec3(p + d.xy * deck, deck * d.z), vec3(0.0, 1.0, 0.0), sun);
          if (d.y < 0.0 && deck * d.z >= o0.z + 0.42 && deck * d.z < o0.z + 0.85) seen = uBoards * opLight(r, vec3(p + d.xy * deck, deck * d.z), vec3(0.0, 1.0, 0.0), sun);
          if (up > 0.0 && up < r.f.w && abs(s.x) < h.x + 1.2) {
            vec4 thing = opPicture(r.b.w, vec2(s.x + r.f.z * 0.5, up), r.f.zw, (o0.z + 0.42) / d.z);
            seen = mix(seen, thing.rgb / max(thing.a, 0.05) * opLight(r, vec3(s, o0.z + 0.42), vec3(0.0, 0.0, -1.0), sun) * 1.15, smoothstep(0.35, 0.65, thing.a));
          }
        }
        if (o3.x > 0.5) {
          vec2 c = p + d.xy / d.z * (o0.z + 0.08);
          float fold = 0.82 + 0.18 * sin(c.x * 46.0 + 2.0 * sin(c.y * 2.0));
          float cover;
          if (o3.x < 1.5) {
            // Lace across the lower sash and drawn to the sides above it.
            float side = smoothstep(h.x * (0.62 + 0.16 * (c.y / h.y)), h.x * (0.7 + 0.16 * (c.y / h.y)), abs(c.x));
            cover = max(side * 0.93, (1.0 - smoothstep(-0.02, 0.02, c.y + 0.02)) * 0.5);
          } else {
            float hem = h.y - 2.0 * h.y * o3.y;
            cover = smoothstep(hem - 0.01, hem + 0.01, c.y) * 0.97;
            fold = 1.0 - 0.25 * opBar(c.y, hem + 0.04, 0.012, aa);
          }
          vec3 lamp = mix(uGas, uElectric, r.f.y) * uLamps * r.lit * r.e.w;
          vec3 cloth = uCurtain * fold * (uDay * 0.62 + uSunLight * 0.5 * opSun * max(sun.z, 0.0) + lamp * 0.42);
          seen = mix(seen, cloth, cover);
        }
        if (glass > 0.0) {
          // Old glass: it mirrors the sky and the house over the road, a little unevenly from pane to pane.
          float wave = 0.05 * sin(q.x * 7.0 + o5.x * 40.0) * sin(q.y * 5.0 + o5.x * 17.0) + 0.04 * (fract(o5.x * 7.0 + step(0.0, q.x) * 0.37 + step(0.0, q.y) * 0.61) - 0.5);
          float slope = d.y + wave;
          vec3 across = mix(uDay * vec3(0.36, 0.33, 0.28), uSkyShown, smoothstep(0.08, 0.26, slope));
          float mirror = 0.13 + 0.85 * pow(1.0 - d.z, 3.0);
          seen = mix(seen, mix(seen * 0.88, across, mirror), glass);
        }
      }
      // A soft edge where the light catches the bars.
      diffuseColor.rgb = paint * wood;
      opSolid = wood;
      opGlow = seen * (1.0 - wood);
    }
  }
}`;

export interface OpeningsLight {
  sky: THREE.Color;
  toSun: THREE.Vector3;
  sunColour: THREE.Color;
  /** Strength of the sun's light as the street gets it. */
  sun: number;
  /** 0 by day, 1 at night. */
  night: number;
  /** Lamps behind the windows, 0 to 1. */
  lamps: number;
}
export interface OpeningsMaterial {
  material: THREE.MeshStandardMaterial;
  table: OpeningsTable;
  setLight: (light: OpeningsLight) => void;
  /** For the tests and the picture tools: whether the rooms are painted yet. */
  stats: () => { openings: number; painted: boolean };
  dispose: () => void;
}

const WHITE = new THREE.Color(1, 1, 1);

export function createOpeningsMaterial(): OpeningsMaterial {
  const table = new OpeningsTable();
  const pictures = createRoomPictures();
  const uniforms = {
    uTable: { value: table.texture },
    uPictures: { value: pictures },
    uDay: { value: new THREE.Color(1, 1, 1) },
    uSunLight: { value: new THREE.Color(0, 0, 0) },
    uToSun: { value: new THREE.Vector3(0, 1, 0) },
    uSkyShown: { value: new THREE.Color(0.6, 0.7, 0.8) },
    uLamps: { value: 0 },
    uGas: { value: new THREE.Color(1, 0.6, 0.26) },
    uElectric: { value: new THREE.Color(1, 0.84, 0.62) },
    uStone: { value: new THREE.Color(PALETTE['whitestone.dressed'].color) },
    uGreen: { value: new THREE.Color(PALETTE['joinery.green'].color) },
    uRed: { value: new THREE.Color(PALETTE['joinery.red'].color) },
    uCeiling: { value: new THREE.Color(INTERIOR.plaster) },
    uBoards: { value: new THREE.Color(INTERIOR.kauri) },
    uCurtain: { value: new THREE.Color(INTERIOR.linen) },
    uIron: { value: new THREE.Color(INTERIOR.iron) },
  };
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
  material.name = 'openings';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <begin_vertex>', VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_HEAD)
      .replace('#include <map_fragment>', FRAGMENT_BODY)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = opRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(opNormal, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = opGlow;')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
reflectedLight.directDiffuse *= opSun;
reflectedLight.directSpecular *= opSun * opSolid;
reflectedLight.indirectDiffuse *= opSky;
reflectedLight.indirectSpecular *= opSky * opSolid;`
      );
  };
  material.customProgramCacheKey = () => 'openings';
  const day = new THREE.Color();
  return {
    material,
    table,
    stats: () => ({ openings: table.count, painted: pictures.userData.painted === true }),
    setLight: ({ sky, toSun, sunColour, sun, night, lamps }) => {
      const strength = Math.max(0, Math.min(1, sun / 2.1));
      const level = (0.42 + 0.5 * strength) * (1 - night) + 0.03 * night;
      day.copy(sky).lerp(WHITE, 0.6).multiplyScalar(level);
      uniforms.uDay.value.copy(day);
      uniforms.uSunLight.value.copy(sunColour).multiplyScalar(0.75 * sun * (1 - night));
      uniforms.uToSun.value.copy(toSun);
      uniforms.uSkyShown.value.copy(sky).multiplyScalar(0.9);
      uniforms.uLamps.value = lamps;
    },
    dispose: () => {
      material.dispose();
      table.texture.dispose();
      pictures.dispose();
    },
  };
}
