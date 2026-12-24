// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { scrolled } from '#mobile/lib/reanimated.fixture';

vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 0, left: 0 }),
}));

const { PinnedTop } = await import('./pinned-top.component');

afterEach(cleanup);

const opacityOf = (text: string) => screen.getByText(text).parentElement?.style.opacity;

describe('the top of a tab', () => {
  it('names the tab only once the page has scrolled its own name away', () => {
    const { rerender } = render(<PinnedTop title="Films" fade={scrolled(0)} />);
    const atRest = opacityOf('Films');

    rerender(<PinnedTop title="Films" fade={scrolled(100)} />);

    expect(atRest).toBe('0');
    expect(opacityOf('Films')).toBe('1');
  });

  it('shows what it was given all along', () => {
    render(
      <PinnedTop fade={scrolled(0)}>
        <button type="button">Downloads</button>
      </PinnedTop>,
    );

    expect(opacityOf('Downloads')).not.toBe('0');
  });
});
