// @vitest-environment jsdom
import type { KromieRootProps } from '@kromatv/kromies';
import type { ComponentType, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { perform, propsByHand } from '#site/components/scene/theatre.fixture';
import { SCENES } from '#site/lib/reel';
import { APART } from '#site/lib/together/plan';
import { LiveTogether } from './live-together.component';

vi.mock('#site/components/scene/on-stage', () => ({
  onStage: (_framings: unknown, Things: ComponentType) => Things,
}));

vi.mock('@kromatv/kromies', () => ({
  Kromie: {
    Set: ({ children }: { children: ReactNode }) => children,
    Root: ({ who, mood }: KromieRootProps) => <group name={`${who} feels ${mood}`} />,
    Popcorn: () => null,
    Cap: () => null,
  },
}));

const WIDE = { width: 800, height: 400 };

function show(film: string, size = WIDE) {
  const begin = vi.fn(() => () => undefined);
  const scene = SCENES.find(({ id }) => id === film) ?? expect.unreachable('no such film');
  const video = document.createElement('video');
  const stage = perform(<LiveTogether film={video} scene={scene} begin={begin} />, size);
  return { begin, stage };
}

beforeEach(() => propsByHand());

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('LiveTogether', () => {
  it('starts the film once both homes are there', async () => {
    const { begin, stage } = show('spring');

    const { wait } = await stage;
    await wait(1);

    expect(begin).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['spring', 'wow'],
    ['sprite-fright', 'laugh'],
    ['cosmos-laundromat', 'joy'],
  ])('has both feel the same thing at %s', async (film, mood) => {
    const { state } = await show(film).stage;

    expect(state.scene.getObjectByName(`coco feels ${mood}`)).toBeDefined();
    expect(state.scene.getObjectByName(`indi feels ${mood}`)).toBeDefined();
  });

  it.each([
    ['wide', WIDE],
    ['tall', { width: 300, height: 400 }],
  ] as const)('puts the homes as far apart as a %s stage allows', async (shape, size) => {
    const { state } = await show('spring', size).stage;

    const homes = ['coco', 'indi'].map((who) => {
      const kromie = state.scene.getObjectByName(`${who} feels wow`);
      return kromie?.parent?.parent?.position.x;
    });

    expect(homes).toEqual([-APART[shape], APART[shape]]);
  });
});
