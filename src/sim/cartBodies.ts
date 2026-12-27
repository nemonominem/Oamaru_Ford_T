/**
 * The horse-drawn carts as three.js meshes (C-140): cartKinds.ts says what each is, cartGeometry.ts turns that into
 * triangles, and this file wraps them. All carts of a kind share their shapes, and all carts share two materials and one
 * sheet of lettering, so a cart costs three draw calls (body and two wheels), or four with its churns.
 *
 * Far away a cart is drawn with fewer triangles, and its shadow always is (thinOut).
 */
import * as THREE from 'three';
import { cartShape, SIGN_SHEET, wheelShape, type TriangleList } from './cartGeometry';
import { CART_KINDS, CART_SIGNS, type CartKind, type CartKindId, type CartLettering, type CartSign } from './cartKinds';
import { thinOut } from './render/drawBudget';
import { throwSimpleShadow } from './render/shadowShape';

type Track = <T extends { dispose: () => void }>(item: T) => T;

export interface BuiltCart {
  id: CartKindId;
  kind: CartKind;
  /** Body, load and wheels in the joint's frame (CART_JOINT). */
  group: THREE.Group;
  wheels: THREE.Mesh[];
}

export interface CartWorkshop {
  build: (id: CartKindId) => BuiltCart;
}

/** Turns a cart's wheels for a stretch of road. */
export function rollCart(cart: Pick<BuiltCart, 'kind' | 'wheels'>, metres: number): void {
  for (const w of cart.wheels) w.rotation.x += metres / cart.kind.wheel.radius;
}

function paintSigns(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SIGN_SHEET.width;
  canvas.height = SIGN_SHEET.height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const id of Object.keys(CART_SIGNS) as CartSign[]) {
    const sign: CartLettering = CART_SIGNS[id];
    const { ground, letters } = sign;
    const { x, y, w, h } = SIGN_SHEET.places[id];
    ctx.fillStyle = ground;
    const past = SIGN_SHEET.gutter;
    ctx.fillRect(x - past, y - past, w + past * 2, h + past * 2);
    ctx.fillStyle = letters;
    ctx.font = `bold ${Math.round(h * 0.7)}px Georgia, serif`;
    if ('text' in sign) ctx.fillText(sign.text, x + w / 2, y + h * 0.53, w * 0.92);
    else for (const g of sign.groups) {
      // Each word fills its own measured field, whatever the letter's natural width.
      const scale = h / sign.size[1];
      const m = ctx.measureText(g.text);
      const [wide, high] = [m.actualBoundingBoxLeft + m.actualBoundingBoxRight, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent];
      ctx.save();
      ctx.translate(x + w / 2 + g.at[0] * scale, y + h / 2 - g.at[1] * scale);
      ctx.scale((g.size[0] * scale) / wide, (g.size[1] * scale) / high);
      ctx.fillText(g.text, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      ctx.restore();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.name = 'cart-lettering';
  return texture;
}

function geometryOf(list: TriangleList): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(list.position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(list.normal, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(list.color, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(list.uv, 2));
  return geo;
}

/** How much of the error allowed by distance the parts may use (thinOut). The spokes of a wheel stand free against light gravel, where a coarser one shows. */
const BODY_SHARE = 0.5;
const WHEEL_SHARE = 0.1;

/** One workshop per town: it keeps the shapes, so a second dray costs no memory. `track` disposes them with the traffic. */
export function createCartWorkshop(track: Track): CartWorkshop {
  const painted = track(new THREE.MeshStandardMaterial({ map: track(paintSigns()), vertexColors: true, roughness: 0.8 }));
  painted.name = 'cart-paint';
  const metal = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 }));
  metal.name = 'cart-tinware';
  const made = new Map<string, THREE.BufferGeometry | null>();

  /** One shape per part and kind, shared by every cart of that kind. */
  const shapes = (key: string, share: number, make: () => TriangleList): THREE.BufferGeometry | null => {
    let geo = made.get(key);
    if (geo === undefined) {
      const list = make();
      geo = list.position.length ? track(geometryOf(list)) : null;
      if (geo) thinOut(geo, track, share);
      made.set(key, geo);
    }
    return geo;
  };

  return {
    build: (id) => {
      const kind: CartKind = CART_KINDS[id];
      const group = new THREE.Group();
      group.name = kind.label;
      const add = (geo: THREE.BufferGeometry | null, material: THREE.Material) => {
        if (!geo) return null;
        const mesh = new THREE.Mesh(geo, material);
        throwSimpleShadow(mesh);
        group.add(mesh);
        return mesh;
      };
      add(shapes(`${id}/body`, BODY_SHARE, () => cartShape(kind).painted), painted);
      add(shapes(`${id}/metal`, BODY_SHARE, () => cartShape(kind).metal), metal);
      const wheels = ([-1, 1] as const).map((side) => {
        const wheel = add(shapes(`${id}/wheel${side}`, WHEEL_SHARE, () => wheelShape(kind.wheel, side)), painted)!;
        wheel.position.set(side * kind.wheel.x, kind.wheel.radius, kind.axle.z);
        return wheel;
      });
      return { id, kind, group, wheels };
    },
  };
}
