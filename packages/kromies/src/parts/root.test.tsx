// @vitest-environment jsdom
import { Material, Object3D, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Kromie } from '../kromie';
import { PlaceContext } from '../stage/place.context';
import { modelsFromDisk, perform } from '../stage/theatre.fixture';

const LEFT = 1.5;

const FUR_SKIN_FACE_AND_THREE_SHADOWS = 6;

function armOf(scene: Object3D): Vector3 {
  scene.updateMatrixWorld(true);
  const arm = scene.getObjectByName('armL');
  const [x, y, z] = arm?.userData.tip ?? [];
  return new Vector3(x, y, z).transformDirection(arm?.matrixWorld ?? scene.matrixWorld);
}

beforeEach(() => modelsFromDisk());

describe('Kromie.Root', () => {
  it('stands where its stage puts it', async () => {
    const { state } = await perform(
      <PlaceContext value={LEFT}>
        <Kromie.Root />
      </PlaceContext>,
    );

    expect(state.scene.children[0]?.position.x).toBe(LEFT);
  });

  it.each([
    ['beanie', Kromie.Beanie],
    ['bow', Kromie.Bow],
    ['bow-tie', Kromie.BowTie],
    ['cap', Kromie.Cap],
    ['cinema-glasses', Kromie.CinemaGlasses],
    ['clapper', Kromie.Clapper],
    ['crown', Kromie.Crown],
    ['glasses', Kromie.Glasses],
    ['headphones', Kromie.Headphones],
    ['leaf', Kromie.Leaf],
    ['phone', Kromie.Phone],
    ['popcorn', Kromie.Popcorn],
    ['remote', Kromie.Remote],
    ['shades', Kromie.Shades],
    ['tablet', Kromie.Tablet],
  ])('carries its %s with its head', async (name, Part) => {
    const { state } = await perform(
      <PlaceContext value={0}>
        <Kromie.Root>
          <Part />
        </Kromie.Root>
      </PlaceContext>,
    );

    const carried = state.scene.getObjectByName('head')?.children.map((part) => part.name);

    expect(carried).toContain(`/packages/kromies/src/assets/${name}.glb`);
  });

  it('puts its laptop on the ground, where it stays', async () => {
    const theatre = await perform(
      <PlaceContext value={0}>
        <Kromie.Root move="dance">
          <Kromie.Laptop />
        </Kromie.Root>
      </PlaceContext>,
    );
    const { scene } = theatre.state;
    const laptopAt = () => {
      scene.updateMatrixWorld(true);
      const laptop = scene.getObjectByProperty('name', '/packages/kromies/src/assets/laptop.glb');
      return new Vector3().setFromMatrixPosition(laptop?.matrixWorld ?? scene.matrixWorld);
    };
    const before = laptopAt();

    await theatre.wait(0.4);

    expect(before.x).toBeGreaterThan(0.4);
    expect(before.y).toBe(0);
    expect(laptopAt()).toEqual(before);
  });

  it('keeps an arm round what it holds, and lets it fall once it holds nothing', async () => {
    const theatre = await perform(
      <PlaceContext value={0}>
        <Kromie.Root>
          <Kromie.Popcorn />
        </Kromie.Root>
      </PlaceContext>,
    );
    await theatre.wait(0.05);
    const holding = armOf(theatre.state.scene);

    await theatre.show(
      <PlaceContext value={0}>
        <Kromie.Root />
      </PlaceContext>,
    );
    await theatre.wait(0.1);

    expect(armOf(theatre.state.scene).y).toBeLessThan(holding.y - 0.2);
  });

  it('looks at the pointer, wherever it is on the page', async () => {
    const theatre = await perform(
      <PlaceContext value={0}>
        <Kromie.Root />
      </PlaceContext>,
    );
    const head = theatre.state.scene.getObjectByName('head');
    vi.spyOn(theatre.state.gl.domElement, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 100, 100),
    );

    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 900, clientY: 50 }));
    await theatre.wait(1);
    await theatre.wait(2);

    expect(head?.rotation.y).toBeGreaterThan(0.05);
  });

  it('frees its plush, its face and its shadows once it leaves', async () => {
    const theatre = await perform(
      <PlaceContext value={0}>
        <Kromie.Root />
      </PlaceContext>,
    );
    const freed = vi.spyOn(Material.prototype, 'dispose');

    await theatre.show(null);

    expect(freed).toHaveBeenCalledTimes(FUR_SKIN_FACE_AND_THREE_SHADOWS);
    expect(theatre.state.scene.children).toEqual([]);
  });

  it('goes to a new move from the one before it', async () => {
    const theatre = await perform(
      <PlaceContext value={0}>
        <Kromie.Root move="breathe" />
      </PlaceContext>,
    );
    await theatre.wait(0.05);
    const resting = armOf(theatre.state.scene);

    await theatre.show(
      <PlaceContext value={0}>
        <Kromie.Root move="cheer" />
      </PlaceContext>,
    );
    await theatre.wait(1);

    expect(armOf(theatre.state.scene).y).toBeGreaterThan(resting.y);
  });
});
