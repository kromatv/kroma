// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { type Anchor, PageScrollContext, RowContext } from './reveal-contexts';
import { useRevealRow } from './use-reveal-row.hook';

const ROW: Anchor = { current: null };

function reveal(row: Anchor | null) {
  const page = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      PageScrollContext.Provider,
      { value: page },
      createElement(RowContext.Provider, { value: row }, children),
    );
  renderHook(() => useRevealRow(), { wrapper }).result.current();
  return page.mock.calls;
}

describe('useRevealRow', () => {
  it('asks the page for the row it is in', () => {
    expect(reveal(ROW)).toEqual([[ROW]]);
  });

  it('asks nothing in no row, or on no page', () => {
    expect(reveal(null)).toEqual([]);
    expect(() => renderHook(() => useRevealRow()).result.current()).not.toThrow();
  });
});
