/**
 * The horse-drawn carts as three.js meshes (C-140): cartKinds.ts says what each is, cartGeometry.ts turns that into
 * triangles, and this file wraps them. All carts of a kind share their shapes, and all carts share two materials and one
 * sheet of lettering, so a cart costs three draw calls (body and two wheels), or four with its churns.
 *
 * Far versions come from the same rows (DRAW_RULES.tiers) and reach the drawing budget through `farShapes`.
 */
import * as THREE from 'three';
import { cartShape, NEAR_FINENESS, SIGN_SHEET, wheelShape, type Fineness, type TriangleList } from './cartGeometry';
import { CART_KINDS, CART_SIGNS, type CartKind, type CartKindId, type CartSign } from './cartKinds';
import { DRAW_RULES, setFarShapes } from './render/drawBudget';

type Track = <T extends { dispose: () => void }>(item: T) => T;

/** What the cart needs of a figure to seat it or stand it up with the reins. */
export interface CartDriver {
  group: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftElbow: THREE.Object3D;
  rightElbow: THREE.Object3D;
}

export interface BuiltCart {
  kind: CartKind;
  /** Body, load and wheels in the joint's frame (CART_JOINT). */
  group: THREE.Group;
  wheels: THREE.Mesh[];
  /** Puts a figure in the driver's place. Build it seated, with leg room, when `kind.driver.pose` is 'sits'. */
  seat: (driver: CartDriver) => void;
}

export interface CartWorkshop {
  build: (id: CartKindId) => BuiltCart;
}

/** A seated figure (characterModels.ts) as a carter: its scale, and the underside of its hips above its own origin. */
const CARTER = { scale: 0.86, hipsUnder: 0.045 } as const;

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
    const { text, ground, letters } = CART_SIGNS[id];
    const { x, y, w, h } = SIGN_SHEET.places[id];
    ctx.fillStyle = ground;
    const past = SIGN_SHEET.gutter;
    ctx.fillRect(x - past, y - past, w + past * 2, h + past * 2);
    ctx.fillStyle = letters;
    ctx.font = `bold ${Math.round(h * 0.7)}px Georgia, serif`;
    ctx.fillText(text, x + w / 2, y + h * 0.53, w * 0.92);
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

/** One workshop per town: it keeps the shapes, so a second dray costs no memory. `track` disposes them with the traffic. */
export function createCartWorkshop(track: Track): CartWorkshop {
  const painted = track(new THREE.MeshStandardMaterial({ map: track(paintSigns()), vertexColors: true, roughness: 0.8 }));
  painted.name = 'cart-paint';
  const metal = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 }));
  metal.name = 'cart-tinware';
  const made = new Map<string, THREE.BufferGeometry | null>();

  /** The near shape, with its far versions attached. */
  const shapes = (key: string, make: (fine: Fineness) => TriangleList): THREE.BufferGeometry | null => {
    let geo = made.get(key);
    if (geo === undefined) {
      const list = make(NEAR_FINENESS);
      geo = list.position.length ? track(geometryOf(list)) : null;
      // One tier later than the limits allow. From 45 m the coarser cart would save 700 triangles of 2,300 and change up to 57 pixels
      // of a passing cart; so it is drawn whole up to 100 m, and from there as the 45 m limits have it.
      if (geo) {
        const near = geo;
        setFarShapes(near, DRAW_RULES.tiers.map((_, i) => (i === 0 ? near : track(geometryOf(make(DRAW_RULES.tiers[i - 1]))))));
      }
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
        mesh.castShadow = true;
        group.add(mesh);
        return mesh;
      };
      add(shapes(`${id}/body`, (fine) => cartShape(kind, fine).painted), painted);
      add(shapes(`${id}/metal`, (fine) => cartShape(kind, fine).metal), metal);
      const wheels = ([-1, 1] as const).map((side) => {
        const wheel = add(shapes(`${id}/wheel${side}`, (fine) => wheelShape(kind.wheel, side, fine)), painted)!;
        wheel.position.set(side * kind.wheel.x, kind.wheel.radius, kind.axle.z);
        return wheel;
      });
      return {
        kind,
        group,
        wheels,
        seat: (driver) => {
          const { pose, at } = kind.driver;
          const sits = pose === 'sits';
          driver.group.position.set(...at);
          if (sits) {
            driver.group.scale.setScalar(CARTER.scale);
            driver.group.position.y -= CARTER.hipsUnder * CARTER.scale;
          }
          for (const arm of [driver.leftArm, driver.rightArm]) arm.rotation.x = sits ? -0.52 : -0.45;
          for (const elbow of [driver.leftElbow, driver.rightElbow]) elbow.rotation.x = sits ? -0.68 : -1.0;
          group.add(driver.group);
        },
      };
    },
  };
}
