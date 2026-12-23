// @vitest-environment jsdom
import { Color, MeshBasicMaterial, MeshStandardMaterial, PointLight } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { materials, perform } from '#site/components/scene/theatre.fixture';
import { TIME } from '#site/lib/scene/time';
import { FloorLamp } from './floor-lamp.component';
import { Led } from './led.component';

const AT = [0, 0, 0] as const;

afterEach(() => {
  TIME.value = 0;
  vi.unstubAllGlobals();
});

describe('Led', () => {
  it('stays lit when it has no pace', async () => {
    const { state, wait } = await perform(<Led color="#ffffff" at={AT} />);
    TIME.value = 0.7;

    await wait(1);

    expect(materials(state.scene, MeshBasicMaterial)[0]?.color.r).toBeCloseTo(1.6);
  });

  it('goes dark for a moment at its pace, and is lit again', async () => {
    const { state, wait } = await perform(<Led color="#ffffff" at={AT} pace={1} />);
    const lamp = materials(state.scene, MeshBasicMaterial)[0];

    TIME.value = 0.7;
    await wait(1);
    expect(lamp?.color.r).toBeCloseTo(0.2);

    TIME.value = 4;
    await wait(2);

    expect(lamp?.color.r).toBeCloseTo(1.6);
  });
});

describe('FloorLamp', () => {
  it('gives as much light as it is told to, in its colour', async () => {
    const light = { current: 1 };
    const { state, wait } = await perform(<FloorLamp color="#ff8040" tall={1.4} light={light} />);
    const lamp = state.scene.getObjectsByProperty('isPointLight', true)[0];
    const bulb = lamp instanceof PointLight ? lamp : expect.unreachable('it gives no light');
    const globe = materials(state.scene, MeshStandardMaterial).at(-1);

    await wait(1);
    expect(bulb.color.equals(new Color('#ff8040'))).toBe(true);
    expect([bulb.intensity, globe?.emissiveIntensity]).toEqual([5, 1]);

    light.current = 0;
    await wait(2);

    expect([bulb.intensity, globe?.emissiveIntensity]).toEqual([0, 0.04]);
  });
});
