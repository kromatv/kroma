// @vitest-environment jsdom

import { declared } from '@kromatv/ui/testing';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { scrolled } from '#mobile/lib/reanimated.fixture';
import { groundShade } from '#mobile/lib/theme';

vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);

const { BarGround } = await import('./bar-ground.component');

afterEach(cleanup);

const barAfter = (distance: number) => {
  const { container } = render(<BarGround height={100} fade={scrolled(distance)} />);
  return container.querySelector<HTMLElement>('div');
};

const groundAfter = (distance: number) => barAfter(distance)?.style;

describe('the ground behind the top that stays', () => {
  it('comes in once the page has scrolled under it', () => {
    expect(groundAfter(0)?.opacity).toBe('0');
    expect(groundAfter(100)?.opacity).toBe('1');
  });

  it('reaches a little below that top', () => {
    expect(groundAfter(0)?.height).toBe('124px');
  });

  it('stays nearly whole for most of its height, then thins out', () => {
    const paint = barAfter(100)?.firstElementChild;

    expect(paint ? declared(paint, 'background-image') : null).toBe(
      `linear-gradient(to bottom, ${groundShade(1)}, ${groundShade(0.96)} 70%, ${groundShade(0)})`,
    );
  });
});
