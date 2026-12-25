import {
  type BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type InterleavedBufferAttribute,
  Vector3,
} from 'three';
import { around, numbers } from './numbers';
import { type Spots, scatter } from './scatter';
import { tuftFrom } from './tufts';

/** Hairs on a Kromie as large as a hand. */
export const FULL = 90_000;

/** The corners of a hair that bends once, and of one so short on the screen that it need not. */
export const BENT = { start: 0, count: 6 };
export const PLAIN = { start: 6, count: 3 };

/** How far a hair leans at most. What a hair knows is kept from -1 to 1. */
export const WILDEST = 3;

const GATHERED = 30;
const TANGLED = 0.4;
const TUFTED = 0.34;
const COMBED = -0.62;
const GROUND = 0.004;

type Attribute = BufferAttribute | InterleavedBufferAttribute;

const [ROOT, TO_TUFT] = [new Vector3(), new Vector3()];

const GROOMED = new WeakMap<BufferGeometry, Map<number, InstancedBufferGeometry>>();

/** One hair that turns to the camera, twice: a ribbon that ends in a point, and a single face that
 *  covers as much and is widest where it bends. */
function ribbon(): BufferGeometry {
  const hair = new BufferGeometry();
  const bent = [0, 0, 0, -1, 0.4, 0, 1, 0.4, 0, 0, 1, 0];
  const plain = [-1, 0, 0, 2, 0.5, 0, -1, 1, 0];
  hair.setAttribute('position', new Float32BufferAttribute([...bent, ...plain], 3));
  hair.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6]);
  return hair;
}

/** The first `size` numbers of every corner, as plain ones. */
function numbersOf(attribute: Attribute, size: number): Float64Array {
  return Float64Array.from({ length: size * attribute.count }, (_, at) =>
    attribute.getComponent(Math.floor(at / size), at % size),
  );
}

function mixedAt(at: number, known: Float64Array, { corners, shares }: Spots): number {
  const [spot, axis] = [at - (at % 3), at % 3];
  let sum = 0;
  for (let side = spot; side < spot + 3; side += 1) {
    sum += (known[3 * (corners[side] ?? 0) + axis] ?? 0) * (shares[side] ?? 0);
  }
  return sum;
}

/** What the skin is at each spot, in three numbers: a mix of what it is at the corners. */
function mixed(attribute: Attribute, spots: Spots): Float32Array {
  const known = numbersOf(attribute, 3);
  const values = new Float32Array(3 * spots.count);
  for (let at = 0; at < values.length; at += 1) {
    values[at] = mixedAt(at, known, spots);
  }
  return values;
}

/** Three numbers from -1 to 1 for each hair, and one more. */
function small(values: Float32Array, last: () => number): InstancedBufferAttribute {
  const count = values.length / 3;
  const bytes = new Int8Array(4 * count);
  for (let hair = 0; hair < count; hair += 1) {
    bytes[4 * hair] = 127 * (values[3 * hair] ?? 0);
    bytes[4 * hair + 1] = 127 * (values[3 * hair + 1] ?? 0);
    bytes[4 * hair + 2] = 127 * (values[3 * hair + 2] ?? 0);
    bytes[4 * hair + 3] = 127 * last();
  }
  return new InstancedBufferAttribute(bytes, 4, true);
}

interface Leanings {
  leans: Float32Array;
  /** How light each hair is, from 0 between the tufts to 1 in the middle of one. */
  lights: Float32Array;
}

/** Which way each hair leans: with those around it, and towards the middle of its tuft. */
function leanings(roots: Float32Array, next: () => number): Leanings {
  const leans = new Float32Array(roots.length);
  const lights = new Float32Array(roots.length / 3);
  for (let hair = 0; hair < roots.length; hair += 3) {
    const { x, y, z } = ROOT.fromArray(roots, hair);
    lights[hair / 3] = tuftFrom(ROOT, TO_TUFT);
    for (let axis = 0; axis < 3; axis += 1) {
      const flow = Math.sin(17 * x + 23 * y + 2 * axis) + Math.sin(26 * z - 19 * y + 3.1 * axis);
      leans[hair + axis] =
        (TANGLED * around(next) + TUFTED * flow + GATHERED * TO_TUFT.getComponent(axis)) / WILDEST;
    }
    leans[hair + 1] = (leans[hair + 1] ?? 0) + COMBED / WILDEST;
  }
  return { leans, lights };
}

function nearestTo(hair: number, { corners, shares }: Spots): number {
  const [one, two, three] = [
    shares[3 * hair] ?? 0,
    shares[3 * hair + 1] ?? 0,
    shares[3 * hair + 2] ?? 0,
  ];
  const nearest = two > one ? 1 : 0;
  return corners[3 * hair + (three > Math.max(one, two) ? 2 : nearest)] ?? 0;
}

/** A hair moves with the corner that is nearest to its root. */
function carry(hairs: InstancedBufferGeometry, body: BufferGeometry, spots: Spots): void {
  const bones = numbersOf(body.getAttribute('skinIndex'), 4);
  const weights = numbersOf(body.getAttribute('skinWeight'), 4);
  const held = new Uint8Array(4 * spots.count);
  const holds = new Uint8Array(4 * spots.count);
  for (let hair = 0; hair < spots.count; hair += 1) {
    const corner = nearestTo(hair, spots);
    for (let slot = 0; slot < 4; slot += 1) {
      held[4 * hair + slot] = bones[4 * corner + slot] ?? 0;
      holds[4 * hair + slot] = Math.round(255 * (weights[4 * corner + slot] ?? 0));
    }
  }
  hairs.setAttribute('skinIndex', new InstancedBufferAttribute(held, 4));
  hairs.setAttribute('skinWeight', new InstancedBufferAttribute(holds, 4, true));
}

/** What each hair knows: where it grows, in which colour and how it leans, and last how long it
 *  is and how light, which are left to chance. */
function know(hairs: InstancedBufferGeometry, body: BufferGeometry, spots: Spots): void {
  const next = numbers(11);
  const roots = mixed(body.getAttribute('position'), spots);
  const zones = body.hasAttribute('color')
    ? mixed(body.getAttribute('color'), spots)
    : new Float32Array(3 * spots.count).map((_, at) => Math.sign(at % 3));
  hairs.setAttribute('root', new InstancedBufferAttribute(roots, 3));
  hairs.setAttribute(
    'normal',
    small(mixed(body.getAttribute('normal'), spots), () => 0),
  );
  hairs.setAttribute('zone', small(zones, next));
  const { leans, lights } = leanings(roots, next);
  let hair = 0;
  hairs.setAttribute(
    'lean',
    small(leans, () => lights[hair++] ?? 0),
  );
}

function plant(body: BufferGeometry, count: number): InstancedBufferGeometry {
  const at = body.getAttribute('position');
  const zone = body.hasAttribute('color') ? body.getAttribute('color') : null;
  const wantedAt = (corner: number) =>
    at.getY(corner) > GROUND ? 0.03 + 0.97 * (zone?.getZ(corner) ?? 1) : 0;
  const spots = scatter(body, count, { next: numbers(7), wantedAt });
  const hairs = new InstancedBufferGeometry();
  know(hairs, body, spots);
  if (body.hasAttribute('skinIndex')) {
    carry(hairs, body, spots);
  }
  const hair = ribbon();
  hairs.index = hair.index;
  hairs.setAttribute('position', hair.getAttribute('position'));
  hairs.instanceCount = count;
  body.computeBoundingBox();
  hairs.boundingBox = body.boundingBox;
  return hairs;
}

/** The hairs of a body, planted once for every Kromie that wears as many. */
export function groomed(body: BufferGeometry, count: number): InstancedBufferGeometry {
  const planted = GROOMED.get(body) ?? new Map<number, InstancedBufferGeometry>();
  const lab: any = globalThis;
  const from = performance.now();
  const hairs = planted.get(count) ?? plant(body, count);
  lab.__lab?.('plant', { count, ms: performance.now() - from });
  GROOMED.set(body, planted.set(count, hairs));
  return hairs;
}
