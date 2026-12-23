// @vitest-environment jsdom
import { Color, type Object3D, PointLight, ShaderMaterial, Texture } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { materials, perform, propsByHand } from '#site/components/scene/theatre.fixture';
import { GlassMaterial } from '#site/lib/devices/glass.material';
import { ScreenGlow } from '#site/lib/devices/screen-glow';
import { ScreenLight } from '#site/lib/devices/screen-light';
import { FilmLight } from './film-light.component';
import { Laptop } from './laptop.component';
import { Television } from './television.component';

function lampIn<Lamp extends Object3D>(scene: Object3D, kind: new (...args: never[]) => Lamp) {
  const [lamp] = scene.getObjectsByProperty('isLight', true);
  return lamp instanceof kind ? lamp : expect.unreachable('there is no lamp');
}

beforeEach(() => propsByHand());

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Television', () => {
  it('throws the colour of its film on those before it', async () => {
    const film = new Color(0.7, 0.1, 0.1);
    const { state, wait } = await perform(
      <Television picture={new ShaderMaterial()} light={() => film} />,
    );

    await wait(1);

    const { color, position } = lampIn(state.scene, PointLight);
    expect(color.r).toBeGreaterThan(5 * color.b);
    expect(position.z).toBeGreaterThan(0);
  });

  it('gives back its glass and its light when the scene is gone', async () => {
    const { state, leave } = await perform(
      <Television picture={new ShaderMaterial()} light={() => new Color()} />,
    );
    const gone = vi.fn();
    const lit = materials(state.scene, ShaderMaterial).filter(({ transparent }) => transparent);
    lit.forEach((material) => material.addEventListener('dispose', gone));

    await leave();

    expect(lit).toHaveLength(4);
    await vi.waitFor(() => expect(gone.mock.calls.length).toBeGreaterThanOrEqual(4));
  });
});

describe('FilmLight', () => {
  it('is as strong as the film is bright', async () => {
    const film = new Color('#000000');
    const { state, wait } = await perform(<FilmLight light={() => film} strength={8} />);
    await wait(1);
    const lamp = lampIn(state.scene, PointLight);
    expect(lamp).toMatchObject({ intensity: 8, color: { r: 0, g: 0, b: 0 } });

    film.set('#ffffff');
    await wait(2);

    expect(lamp.color.g).toBeGreaterThan(0.3);
  });
});

describe('Laptop', () => {
  it('lights its own keys in the colour of its picture', async () => {
    const { state, wait } = await perform(<Laptop shows="spring" light="#2040c0" />);

    await wait(1);

    const { color } = lampIn(state.scene, ScreenLight);
    const [glow] = materials(state.scene, ScreenGlow);
    expect(color.b).toBeGreaterThan(5 * color.r);
    expect(glow?.uniforms.uColor?.value.b).toBeGreaterThan(0);
    expect(materials(state.scene, GlassMaterial)).toHaveLength(1);
  });

  it('shows its picture', async () => {
    const { state, wait } = await perform(<Laptop shows="spring" light="#2040c0" />);
    await wait(1);

    const shown = materials(state.scene, ShaderMaterial).flatMap(({ uniforms }) =>
      Object.values(uniforms).map(({ value }) => value),
    );

    expect(shown.filter((one) => one instanceof Texture).map(({ name }) => name)).toContainEqual(
      expect.stringContaining('laptop-spring'),
    );
  });
});
