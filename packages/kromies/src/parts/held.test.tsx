import { type Object3D, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { Kromie } from '../kromie';
import type { MoveName } from '../move/moves';
import { modelsFromDisk, perform } from '../stage/theatre.fixture';

const HELD = [
  ['balloon', Kromie.Balloon],
  ['camera', Kromie.Camera],
  ['clapper', Kromie.Clapper],
  ['coconut', Kromie.Coconut],
  ['cupcake', Kromie.Cupcake],
  ['gamepad', Kromie.Gamepad],
  ['heart', Kromie.Heart],
  ['ice-cream', Kromie.IceCream],
  ['magnifying-glass', Kromie.MagnifyingGlass],
  ['microphone', Kromie.Microphone],
  ['mug', Kromie.Mug],
  ['phone', Kromie.Phone],
  ['pizza', Kromie.Pizza],
  ['popcorn', Kromie.Popcorn],
  ['remote', Kromie.Remote],
  ['tablet', Kromie.Tablet],
  ['trophy', Kromie.Trophy],
  ['wand', Kromie.Wand],
] as const;

type Part = (typeof HELD)[number][1];

async function holding(Thing: Part, name: string, move: MoveName) {
  const { state, wait } = await perform(
    <Kromie.Set>
      <Kromie.Root move={move}>
        <Thing />
      </Kromie.Root>
    </Kromie.Set>,
  );
  await wait(0.1);
  await wait(0.2);
  state.scene.updateMatrixWorld(true);
  const place = (part?: Object3D) =>
    new Vector3().setFromMatrixPosition(part?.matrixWorld ?? state.scene.matrixWorld);
  const thing = state.scene.getObjectByName(`/packages/kromies/src/assets/${name}.glb`);
  const handOf = (side: 'L' | 'R') => {
    const fore = state.scene.getObjectByName(`fore${side}`);
    const [x, y, z] = fore?.userData.tip ?? [];
    return new Vector3(x, y, z).applyMatrix4(fore?.matrixWorld ?? state.scene.matrixWorld);
  };
  return { hand: place(thing?.parent ?? undefined), left: handOf('L'), right: handOf('R') };
}

beforeEach(() => modelsFromDisk());

describe('what a Kromie holds', () => {
  it.each(HELD)('has its %s in a hand', async (name, Thing) => {
    const { hand, left, right } = await holding(Thing, name, 'breathe');

    const middle = left.clone().lerp(right, 0.5);
    const nearest = Math.min(...[left, right, middle].map((place) => place.distanceTo(hand)));

    expect(nearest).toBeLessThan(1e-5);
  });

  it('stays where it is written when nobody is there to hold it', async () => {
    const { state, show } = await perform(
      <Kromie.Set>
        <Kromie.Mug />
      </Kromie.Set>,
    );

    const nameOfMug = '/packages/kromies/src/assets/mug.glb';
    const place = state.scene.getObjectByName(nameOfMug)?.getWorldPosition(new Vector3());
    await show(<Kromie.Set>{null}</Kromie.Set>);

    expect(place).toEqual(new Vector3(0, 0.02, 0.02));
    expect(state.scene.getObjectByName(nameOfMug)).toBeUndefined();
  });

  it('keeps the arms of a move that has a place for it', async () => {
    const { hand, right } = await holding(Kromie.Microphone, 'microphone', 'sing');

    expect(hand.distanceTo(right)).toBeLessThan(1e-5);
    expect(right.x).toBeGreaterThan(-0.2);
  });

  it('holds it out in a move that has none', async () => {
    const { right } = await holding(Kromie.Microphone, 'microphone', 'breathe');

    expect(right.x).toBeLessThan(-0.3);
  });
});
