import {
  type BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type InterleavedBufferAttribute,
} from 'three';
import { around, numbers } from './numbers';
import { type Spot, scatter } from './scatter';

/** Hairs on a Kromie as large as a hand. */
export const FULL = 60_000;

const TANGLED = 0.48;
const TUFTED = 0.25;
const COMBED = -0.38;
const GROUND = 0.004;

type Attribute = BufferAttribute | InterleavedBufferAttribute;

const GROOMED = new WeakMap<BufferGeometry, Map<number, InstancedBufferGeometry>>();

/** One hair: a ribbon that bends once, ends in a point, and turns to the camera. */
function ribbon(): BufferGeometry {
  const hair = new BufferGeometry();
  const corners = [-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, 0, 1, 0];
  hair.setAttribute('position', new Float32BufferAttribute(corners, 3));
  hair.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  return hair;
}

function mixed(attribute: Attribute, { corners, shares }: Spot, axis: number): number {
  return corners.reduce(
    (sum, corner, side) => sum + (shares[side] ?? 0) * attribute.getComponent(corner, axis),
    0,
  );
}

/** Hairs that grow near each other lean the same way. */
function flow(attribute: Attribute, spot: Spot, axis: number): number {
  const at = [0, 1, 2].map((side) => mixed(attribute, spot, side));
  const [x = 0, y = 0, z = 0] = at;
  return Math.sin(17 * x + 23 * y + 2 * axis) + Math.sin(26 * z - 19 * y + 3.1 * axis);
}

/** The four bones that carry a point most, out of those that carry its corners. */
function bonesAt(body: BufferGeometry, { corners, shares }: Spot): [number, number][] {
  const carried = new Map<number, number>();
  for (let step = 0; step < 12; step += 1) {
    const side = Math.floor(step / 4);
    const corner = corners[side] ?? 0;
    const bone = body.getAttribute('skinIndex').getComponent(corner, step % 4);
    const weight = body.getAttribute('skinWeight').getComponent(corner, step % 4);
    carried.set(bone, (carried.get(bone) ?? 0) + (shares[side] ?? 0) * weight);
  }
  return [...carried].sort(([, one], [, other]) => other - one).slice(0, 4);
}

function carry(hairs: InstancedBufferGeometry, body: BufferGeometry, spots: readonly Spot[]): void {
  const bones = new Uint8Array(4 * spots.length);
  const weights = new Float32Array(4 * spots.length);
  for (const [hair, spot] of spots.entries()) {
    const held = bonesAt(body, spot);
    const total = held.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [slot, [bone, weight]] of held.entries()) {
      bones[4 * hair + slot] = bone;
      weights[4 * hair + slot] = weight / total;
    }
  }
  hairs.setAttribute('skinIndex', new InstancedBufferAttribute(bones, 4));
  hairs.setAttribute('skinWeight', new InstancedBufferAttribute(weights, 4));
}

type ValueOf = (spot: Spot, axis: number) => number;

/** One value of this width for every hair. */
function own(spots: readonly Spot[], width: number, valueOf: ValueOf): InstancedBufferAttribute {
  const values = spots.flatMap((spot) =>
    Array.from({ length: width }, (_, axis) => valueOf(spot, axis)),
  );
  return new InstancedBufferAttribute(Float32Array.from(values), width);
}

function zoneOf(body: BufferGeometry): Attribute | null {
  return body.hasAttribute('color') ? body.getAttribute('color') : null;
}

/** What each hair knows: where it grows, in which colour, and how it leans. */
function valuesOf(body: BufferGeometry, next: () => number): [string, number, ValueOf][] {
  const at = body.getAttribute('position');
  const up = body.getAttribute('normal');
  const zone = zoneOf(body);
  const lean: ValueOf = (spot, axis) =>
    TANGLED * around(next) + TUFTED * flow(at, spot, axis) + (axis === 1 ? COMBED : 0);
  return [
    ['root', 3, (spot, axis) => mixed(at, spot, axis)],
    ['normal', 3, (spot, axis) => mixed(up, spot, axis)],
    ['zone', 3, (spot, axis) => (zone ? mixed(zone, spot, axis) : Math.sign(axis))],
    ['lean', 3, lean],
    ['chance', 2, next],
  ];
}

function plant(body: BufferGeometry, count: number): InstancedBufferGeometry {
  const next = numbers(7);
  const at = body.getAttribute('position');
  const zone = zoneOf(body);
  const wantedAt = (corner: number) =>
    at.getY(corner) > GROUND ? 0.03 + 0.97 * (zone?.getZ(corner) ?? 1) : 0;
  const spots = scatter(body, count, { next, wantedAt });
  const hairs = new InstancedBufferGeometry();
  for (const [name, width, valueOf] of valuesOf(body, next)) {
    hairs.setAttribute(name, own(spots, width, valueOf));
  }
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
  const hairs = planted.get(count) ?? plant(body, count);
  GROOMED.set(body, planted.set(count, hairs));
  return hairs;
}
