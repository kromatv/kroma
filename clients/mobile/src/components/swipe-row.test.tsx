// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

const finger = vi.hoisted(() => ({ swiped: 0 }));

vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);
vi.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  default: ({
    renderRightActions,
  }: Readonly<{ renderRightActions: (swiped: { value: number }) => ReactNode }>) =>
    renderRightActions({ value: finger.swiped }),
}));

const { SwipeRow } = await import('./swipe-row.component');

afterEach(cleanup);

it.each([
  ['stand past the end of a row at rest', 0, 'translateX(100%)'],
  ['come in behind a row under the finger', 0.25, 'translateX(75%)'],
  ['stop at the end of a row swiped further than they are wide', 1.4, 'translateX(0%)'],
])('has actions that %s', (_case, swiped, place) => {
  finger.swiped = swiped;

  render(<SwipeRow renderActions={() => 'Archive'}>A row</SwipeRow>);

  const actions = screen.getByText('Archive');
  expect(getComputedStyle(actions).transform).toBe(place);
});
