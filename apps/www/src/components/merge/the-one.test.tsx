// @vitest-environment jsdom
import { Mesh } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { materials, perform } from '#site/components/scene/theatre.fixture';
import { LightAround } from '#site/lib/scene/light-around';
import { TheOne } from './the-one.component';

vi.mock('./ring.component', () => ({ Ring: () => null, TURNS: 0 }));

afterEach(() => vi.unstubAllGlobals());

const strengthsOf = (lights: readonly LightAround[]) =>
  lights.map(({ uniforms }) => uniforms.uStrength?.value);

describe('TheOne', () => {
  it('lights the wall and the floor once the seven are one', async () => {
    const clock = { current: 0 };
    const { state, wait } = await perform(<TheOne clock={clock} />);
    const lights = materials(state.scene, LightAround);
    await wait(1);
    const [before = Number.NaN] = strengthsOf(lights);

    clock.current = 8;
    await wait(2);

    const [wall = 0, floor = 0] = strengthsOf(lights);
    expect(wall).toBeGreaterThan(before);
    expect(floor).toBeLessThan(wall);
    expect(floor).toBeGreaterThan(0);
  });

  it('has the middle of the light on the floor under the icon', async () => {
    const { state } = await perform(<TheOne clock={{ current: 8 }} />);
    const [, floor] = state.scene.children.filter((shape) => shape instanceof Mesh);
    const { position, uv } = floor?.geometry.attributes ?? expect.unreachable('no floor');

    const back = position.getZ(0);

    const middle = back + (1 - 0.5 / uv.getY(0)) * (position.getZ(2) - back);

    expect(middle).toBeCloseTo(0);
  });
});
