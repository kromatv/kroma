// @vitest-environment jsdom
import { MeshBasicMaterial, MeshPhysicalMaterial, Texture } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { materials, perform } from '#site/components/scene/theatre.fixture';
import { APPS, goingAt, HIGH } from '#site/lib/merge/merge';
import { AppTile } from './app-tile.component';

const HERE = [1.2, 0.8] as const;

async function tile(app: number) {
  const clock = { current: 0 };
  const stage = await perform(
    <AppTile app={app} at={HERE} larger={2} sheet={new Texture()} clock={clock} />,
  );
  const [program] = stage.state.scene.children;
  const goTo = async (seconds: number) => {
    clock.current = seconds;
    await stage.wait(seconds);
  };
  return { ...stage, goTo, program: program ?? expect.unreachable('there is no program') };
}

const arrival = (app: number) => {
  const seconds = Array.from({ length: 400 }, (_, step) => step / 20);
  return (
    seconds.find((second) => goingAt(app, second).way >= 0.995) ??
    expect.unreachable('it never arrives')
  );
};

afterEach(() => vi.unstubAllGlobals());

describe('AppTile', () => {
  it('waits at its place under its own name', async () => {
    const { program, goTo, state } = await tile(0);

    await goTo(0);

    expect(program.position.toArray()).toEqual([1.2, 0.8, 0]);
    expect(program.visible).toBe(true);
    expect(materials(state.scene, MeshBasicMaterial)[0]?.opacity).toBeCloseTo(0.86);
  });

  it('is gone once it is a part of KROMA, and its name before it', async () => {
    const { program, goTo, state } = await tile(3);

    await goTo(arrival(3));

    expect(program.position.x).toBeCloseTo(0, 1);
    expect(program.position.y).toBeCloseTo(HIGH, 1);
    expect(program.visible).toBe(false);
    expect(materials(state.scene, MeshBasicMaterial)[0]?.opacity).toBe(0);
  });

  it('cuts its face and its name out of the one picture of all of them', async () => {
    const { state } = await tile(2);

    const face = materials(state.scene, MeshPhysicalMaterial)[0]?.map;
    const name = materials(state.scene, MeshBasicMaterial)[0]?.map;

    expect(face?.offset.toArray()).toEqual([2 / APPS, 0.2]);
    expect(name?.offset.toArray()).toEqual([2 / APPS, 0]);
  });
});
