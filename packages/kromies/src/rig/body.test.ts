import { readFile } from 'node:fs/promises';
import { type Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { MOODS } from '../feeling/moods';
import { AT_REST, type Pose } from '../move/pose';
import { Body } from './body';

let model: Object3D;

beforeAll(async () => {
  const file = await readFile(new URL('../assets/body.glb', import.meta.url));
  const { buffer, byteOffset, byteLength } = file;
  const { scene } = await new GLTFLoader().parseAsync(
    buffer.slice(byteOffset, byteOffset + byteLength),
    '',
  );
  model = scene;
});

function show(body: Body, pose: Partial<Pose>): void {
  body.show({ pose: { aims: AT_REST, ...pose }, feeling: MOODS.calm });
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

describe('Body', () => {
  it('points a limb where the pose says, however the body leans', () => {
    const body = new Body(model, 'coco');

    show(body, { aims: { ...AT_REST, armR: [-1, 0, 0], foreR: [0, 1, 0] }, tilt: 20, turn: 30 });

    expect(reach(body, 'armR').distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-4);
    expect(reach(body, 'foreR').distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-4);
  });

  it('lets a limb go back when a pose stops pointing it', () => {
    const [moved, rested] = [new Body(model, 'coco'), new Body(model, 'coco')];
    show(rested, { aims: {} });

    show(moved, { aims: { armL: [0, 1, 0] } });
    show(moved, { aims: {} });

    expect(reach(moved, 'armL').distanceTo(reach(rested, 'armL'))).toBeLessThan(1e-6);
  });

  it('keeps its volume when it stretches, and leaves the floor when it hops', () => {
    const body = new Body(model, 'coco');

    show(body, { stretch: 1.21, hop: 0.1 });

    const { scale, position } = body.figure;
    expect(scale.x * scale.y * scale.z).toBeCloseTo(1, 5);
    expect(position.y).toBe(0.1);
  });

  it('gives each Kromie bones of its own', () => {
    const [one, other] = [new Body(model, 'coco'), new Body(model, 'azu')];

    show(one, { tilt: 30 });

    expect(other.head.quaternion.w).toBe(1);
  });
});
