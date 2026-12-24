// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { scrolled } from './reanimated.fixture';

vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);

const { faded } = await import('./bar-fade');

describe('what the bar takes over from the page', () => {
  it.each([
    [0, 0],
    [76, 0],
    [88, 0.5],
    [100, 1],
    [400, 1],
  ])('scrolled %i points, it shows %f of it', (value, shown) => {
    expect(faded(scrolled(value))).toBe(shown);
  });
});
