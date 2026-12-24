// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTrailingRow } from './trailing-row.hook';

const SETTLE_MS = 100;

const onRow = (first: number) =>
  renderHook(({ row }) => useTrailingRow(row, SETTLE_MS), { initialProps: { row: first } });

const rest = () =>
  act(() => {
    vi.advanceTimersByTime(SETTLE_MS);
  });

describe('the row a native grid trails', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('stays behind a press and catches up once the focus rests', () => {
    const { result, rerender } = onRow(4);

    rerender({ row: 5 });
    const pressed = result.current;
    rest();

    expect([pressed, result.current]).toEqual([4, 5]);
  });

  it('is never more than a row behind a held key, down or up', () => {
    const { result, rerender } = onRow(4);

    rerender({ row: 5 });
    rerender({ row: 6 });
    rerender({ row: 7 });
    const down = result.current;
    rest();
    rerender({ row: 6 });
    rerender({ row: 5 });
    const up = result.current;

    expect([down, up]).toEqual([6, 6]);
  });
});
