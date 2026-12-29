// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useRevisit } from '#tv/shared/revisit.hook';

function open() {
  const ask = vi.fn();
  const view = renderHook(({ asks }) => useRevisit(asks), { initialProps: { asks: ask } });
  return { ask, ...view };
}

const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe('useRevisit', () => {
  it('asks on the way in', () => {
    const { ask } = open();

    expect(ask).toHaveBeenCalledOnce();
  });

  it('does not ask again for a screen that opens with the app', () => {
    const { ask, result } = open();

    act(() => result.current.revisit());

    expect(ask).toHaveBeenCalledOnce();
  });

  it('asks again for a screen that opens five seconds later', () => {
    const { ask, result } = open();

    wait(5000);
    act(() => result.current.revisit());

    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('asks at any time when told to', () => {
    const { ask, result } = open();

    act(() => result.current.refresh());

    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('asks at once when who it asks for changes', () => {
    const other = vi.fn();
    const { rerender } = open();

    rerender({ asks: other });

    expect(other).toHaveBeenCalledOnce();
  });
});
