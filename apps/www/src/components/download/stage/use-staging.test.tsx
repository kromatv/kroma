import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StageId } from '#site/lib/download-stage/plan';
import { DARK_AFTER, useStaging } from './use-staging.hook';

const FIRST: { stage: StageId } = { stage: 'television' };

const staging = () => renderHook(({ stage }) => useStaging(stage), { initialProps: FIRST });

beforeEach(() => {
  vi.useFakeTimers();
});

const pass = (milliseconds: number) =>
  act(() => {
    vi.advanceTimersByTime(milliseconds);
  });

describe('useStaging', () => {
  it('changes what stands there in the dark', () => {
    const { result, rerender } = staging();
    act(() => result.current.onArrive('television'));
    expect(result.current).toMatchObject({ shown: 'television', isDark: false });

    rerender({ stage: 'phone' });
    expect(result.current).toMatchObject({ shown: 'television', isDark: true });

    pass(DARK_AFTER);
    expect(result.current).toMatchObject({ shown: 'phone', isDark: true });

    act(() => result.current.onArrive('phone'));
    expect(result.current).toMatchObject({ shown: 'phone', isDark: false });
  });

  it('waits for nothing where there are only pictures', () => {
    const { result, rerender } = staging();

    rerender({ stage: 'laptop' });
    pass(DARK_AFTER);

    expect(result.current).toMatchObject({ shown: 'laptop', isDark: false });
  });

  it('goes straight to the last of two quick choices', () => {
    const { result, rerender } = staging();

    rerender({ stage: 'laptop' });
    pass(DARK_AFTER / 2);
    rerender({ stage: 'disks' });
    pass(DARK_AFTER / 2);
    expect(result.current.shown).toBe('television');

    pass(DARK_AFTER / 2);
    expect(result.current.shown).toBe('disks');
  });
});
