// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { scrolled } from '#mobile/lib/reanimated.fixture';

vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);

const { BarGround } = await import('./bar-ground.component');

afterEach(cleanup);

const groundAfter = (distance: number) => {
  const { container } = render(<BarGround height={100} fade={scrolled(distance)} />);
  return container.querySelector<HTMLElement>('div')?.style;
};

describe('the ground behind the top that stays', () => {
  it('comes in once the page has scrolled under it', () => {
    expect(groundAfter(0)?.opacity).toBe('0');
    expect(groundAfter(100)?.opacity).toBe('1');
  });

  it('reaches a little below that top', () => {
    const { container } = render(<BarGround height={100} fade={scrolled(100)} />);

    const band = container.firstElementChild?.firstElementChild;

    expect(band).toHaveProperty('style.height', '132px');
  });
});
