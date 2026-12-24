// @vitest-environment jsdom
import { InstancedMesh, Matrix4, type Object3D, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { CONFETTI, HEARTS, NOTES, SPARKLES, STARS, ZEDS } from '../air/paths';
import { Kromie } from '../kromie';
import { modelsFromDisk, perform } from '../stage/theatre.fixture';

async function around(Part: () => React.ReactNode) {
  const { state, wait } = await perform(
    <Kromie.Set>
      <Kromie.Root move="stand">
        <Part />
      </Kromie.Root>
    </Kromie.Set>,
  );
  await wait(0.1);
  let air: Object3D | undefined;
  state.scene.traverse((part) => {
    air = part.userData.floats ? part : air;
  });
  return { air, wait, scene: state.scene };
}

beforeEach(() => modelsFromDisk());

describe('what is around a Kromie', () => {
  it.each([
    ['hearts', HEARTS, Kromie.Hearts],
    ['notes', NOTES, Kromie.Notes],
    ['letters of sleep', ZEDS, Kromie.Snooze],
    ['sparkles', SPARKLES, Kromie.Sparkles],
    ['stars', STARS, Kromie.Stars],
    ['question mark', 1, Kromie.Question],
    ['puffs of steam', 6, Kromie.Steam],
  ])('has %s that move by themselves', async (_, count, Part) => {
    const { air, wait } = await around(Part);
    const places = () =>
      air?.children.map(({ position, scale }) => `${position.toArray().join()} ${scale.x}`);
    const before = places();

    await wait(0.6);

    expect(before).toHaveLength(count);
    expect(places()).not.toEqual(before);
  });

  it('throws paper of many colours', async () => {
    const { air } = await around(Kromie.Confetti);

    const paper = air instanceof InstancedMesh ? air : new InstancedMesh(undefined, undefined, 0);
    const [one, other] = [new Matrix4(), new Matrix4()];
    paper.getMatrixAt(0, one);
    paper.getMatrixAt(1, other);

    expect(paper.count).toBe(CONFETTI);
    expect(one.equals(other)).toBe(false);
    expect(new Set(paper.instanceColor?.array).size).toBeGreaterThan(5);
  });
});

describe('Kromie.Cape', () => {
  it('moves in the wind, but not at the shoulders', async () => {
    const { scene, wait } = await around(Kromie.Cape);
    const cape = scene.getObjectByName('head')?.getObjectByProperty('name', 'cape');
    const corner = (index: number) => {
      const position = Reflect.get(cape ?? {}, 'geometry').getAttribute('position');
      return new Vector3().fromBufferAttribute(position, index);
    };
    const [top, bottom] = [corner(0), corner(41 * 24)];

    await wait(0.6);

    expect(corner(0)).toEqual(top);
    expect(corner(41 * 24).distanceTo(bottom)).toBeGreaterThan(0.003);
  });
});
