import { readFile } from 'node:fs/promises';
import { Group, Mesh, type Object3D, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { HEEL, PIVOT_TO_BOTTOM, PIVOT_TO_GROUND, TOE } from '../anatomy/anatomy';
import { MOODS } from '../feeling/moods';
import { hanging, type Pose, stanceOf } from '../move/pose';
import { Shadow } from '../skin/shadow';
import { unpacked } from '../stage/unpacked';
import { Body } from './body';

let model: Object3D;

beforeAll(async () => {
  const file = await readFile(new URL('../assets/body.glb', import.meta.url));
  const { buffer, byteOffset, byteLength } = file;
  const loader = new GLTFLoader();
  unpacked(loader);
  const { scene } = await loader.parseAsync(buffer.slice(byteOffset, byteOffset + byteLength), '');
  model = scene;
});

function show(body: Body, pose: Partial<Pose>): void {
  body.show({ pose: stanceOf({ aims: hanging(), ...pose }), feeling: MOODS.calm });
  body.figure.updateMatrixWorld(true);
}

function reach(body: Body, limb: string): Vector3 {
  const bone = body.figure.getObjectByName(limb);
  const [x, y, z] = bone?.userData.tip ?? [];
  const joint = new Vector3().setFromMatrixPosition(bone?.matrixWorld ?? body.figure.matrixWorld);
  return bone
    ? bone
        .localToWorld(new Vector3(x, y, z))
        .sub(joint)
        .normalize()
    : joint;
}

function placeOf(body: Body, foot: string): { at: Vector3; up: Vector3 } {
  const bone = body.figure.getObjectByName(foot);
  const matrix = bone?.matrixWorld ?? body.figure.matrixWorld;
  return {
    at: new Vector3().setFromMatrixPosition(matrix),
    up: new Vector3(0, 1, 0).transformDirection(matrix),
  };
}

/** The height of the lowest corner of its skin that goes with a bone. */
function lowestOf(body: Body, name: string): number {
  const skin = body.figure.getObjectByName('fur');
  if (!(skin instanceof SkinnedMesh)) {
    return Number.NaN;
  }
  const bone = skin.skeleton.bones.findIndex((one) => one.name === name);
  const { skinIndex, skinWeight, position } = skin.geometry.attributes;
  const corners = Array.from({ length: position?.count ?? 0 }, (_, corner) => corner);
  const own = corners.filter(
    (corner) => skinIndex?.getX(corner) === bone && (skinWeight?.getX(corner) ?? 0) > 0.6,
  );
  const heights = own.map(
    (corner) => skin.getVertexPosition(corner, new Vector3()).applyMatrix4(skin.matrixWorld).y,
  );
  return Math.min(...heights);
}

function darknessOf(body: Body): number[] {
  const shadows = body.figure.getObjectByName('shadows')?.children ?? [];
  return shadows.map((shadow) => (shadow instanceof Shadow ? shadow.material.opacity : Number.NaN));
}

describe('Body', () => {
  it('points a limb where the pose says, however the body leans', () => {
    const body = new Body(model, 'coco');

    show(body, { aims: { ...hanging(), armR: [-1, 0, 0], foreR: [0, 1, 0] }, tilt: 20, turn: 30 });

    expect(reach(body, 'armR').distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-4);
    expect(reach(body, 'foreR').distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-4);
  });

  it('keeps its volume when it stretches, and the bottom of its ring where it was', () => {
    const body = new Body(model, 'coco');

    show(body, { stretch: 1.21 });

    const { scale, position } = body.head;
    expect(scale.x * scale.y * scale.z).toBeCloseTo(1, 5);
    expect(position.y - PIVOT_TO_BOTTOM * scale.y).toBeCloseTo(0.047, 5);
  });

  it('keeps its feet where they stand, flat, whatever the body does', () => {
    const body = new Body(model, 'coco');
    show(body, {});
    const standing = placeOf(body, 'footL');

    show(body, { tilt: -12, turn: 25, nod: 8, shift: 0.05, rise: 0.04, stretch: 0.9 });

    const { at, up } = placeOf(body, 'footL');
    expect(at.distanceTo(standing.at)).toBeLessThan(1e-5);
    expect(up.y).toBeGreaterThan(0.995);
  });

  it.each([-40, -20, 0, 20, 45, 62, 75])(
    'keeps a foot that turns by %i degrees on the ground, neither in it nor over it',
    (toes) => {
      const body = new Body(model, 'coco');

      show(body, { rise: -0.058, feet: { footL: { lift: 0, toes, ahead: 0.085 } } });

      expect(Math.abs(lowestOf(body, 'footL'))).toBeLessThan(0.009);
    },
  );

  it('turns a foot on its toes, with the ankle going up', () => {
    const body = new Body(model, 'coco');
    show(body, {});
    const standing = placeOf(body, 'footR');

    show(body, { feet: { footR: { lift: 0, toes: -30 } } });

    const { at, up } = placeOf(body, 'footR');
    expect(at.y - standing.at.y).toBeCloseTo(TOE / 2, 5);
    expect(up.z).toBeGreaterThan(0.4);
  });

  it('turns a foot on its heel, with the ankle going up', () => {
    const body = new Body(model, 'coco');
    show(body, {});
    const standing = placeOf(body, 'footR');

    show(body, { feet: { footR: { lift: 0, toes: 30 } } });

    const { at, up } = placeOf(body, 'footR');
    expect(at.y - standing.at.y).toBeCloseTo(HEEL * Math.SQRT1_2, 5);
    expect(up.z).toBeLessThan(-0.4);
  });

  it.each([
    ['looks down', { pose: { nod: 90 }, before: [0, 0, 1], after: [0, -1, 0] }],
    ['turns to its left', { pose: { turn: 90 }, before: [0, 0, 1], after: [1, 0, 0] }],
    ['leans to its right', { pose: { tilt: 90 }, before: [0, 1, 0], after: [-1, 0, 0] }],
  ])('%s', (_name, { pose, before, after }) => {
    const body = new Body(model, 'coco');

    show(body, pose);

    const turned = new Vector3(...before).applyQuaternion(body.head.quaternion);
    expect(turned.distanceTo(new Vector3(...after))).toBeLessThan(1e-5);
  });

  it('leans over a foot from the ground up', () => {
    const body = new Body(model, 'coco');

    show(body, { tilt: 90, shift: 0.05, rise: 0.02 });

    expect(body.head.position.x).toBeCloseTo(0.05 - PIVOT_TO_GROUND, 5);
    expect(body.head.position.y).toBeCloseTo(0.02, 5);
  });

  it('keeps its feet the size they are when the body is squashed', () => {
    const body = new Body(model, 'coco');

    show(body, { stretch: 0.8 });

    const size = new Vector3().setFromMatrixScale(
      body.figure.getObjectByName('footL')?.matrixWorld ?? body.figure.matrixWorld,
    );
    expect(size.y).toBeCloseTo(1, 1);
  });

  it('casts its shadow under its weight, darker when it is low', () => {
    const body = new Body(model, 'coco');

    show(body, { shift: 0.05, tilt: -5, rise: -0.02 });

    const [under, left, right] = body.figure.getObjectByName('shadows')?.children ?? [];
    expect(under?.position.x).toBeCloseTo(0.07, 5);
    expect(left?.position.x).toBe(0.099);
    expect(right?.position.x).toBe(-0.099);
    expect(darknessOf(body)).toEqual([0.54, 0.85, 0.85]);
  });

  it('says which part a model is missing', () => {
    const empty = new Group();

    expect(() => new Body(empty, 'coco')).toThrow('The body has no head.');
  });

  it('casts none under a foot that hangs over an edge', () => {
    const body = new Body(model, 'coco');

    show(body, { feet: { footL: { lift: -0.05, toes: 20 } } });

    expect(darknessOf(body)[1]).toBe(0);
  });

  it('fades the shadow of a foot that leaves the ground', () => {
    const body = new Body(model, 'coco');
    show(body, {});
    const before = darknessOf(body);

    show(body, { feet: { footL: { lift: 0.05, toes: 0 } } });

    const after = darknessOf(body);
    expect(after[1]).toBeCloseTo((0.85 * 4) / 9, 5);
    expect(after[2]).toBe(before[2]);
  });

  it('lets the ends of its hairs come after it when it moves', () => {
    const body = new Body(model, 'coco');
    const pose = stanceOf({ aims: hanging() });
    body.show({ pose, feeling: MOODS.calm }, 0.016);
    const hairs = body.figure.getObjectByName('hairs');
    const { material } = hairs instanceof Mesh ? hairs : expect.unreachable('it has no hair');
    expect(material.sway.length()).toBe(0);

    body.show({ pose: { ...pose, shift: 0.02 }, feeling: MOODS.calm }, 0.016);

    expect(material.sway.x).toBeLessThan(0);
  });

  it('gives each Kromie bones of its own', () => {
    const [one, other] = [new Body(model, 'coco'), new Body(model, 'azu')];

    show(one, { tilt: 30 });

    expect(other.head.quaternion.w).toBe(1);
  });
});
