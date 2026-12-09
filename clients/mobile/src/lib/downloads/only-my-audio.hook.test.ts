// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { keepsOnlyMyAudio } from './audio-choice';
import { useOnlyMyAudio } from './only-my-audio.hook';

describe('useOnlyMyAudio', () => {
  it('is off until the viewer turns it on', () => {
    const { result } = renderHook(() => useOnlyMyAudio());

    expect(result.current.onlyMine).toBe(false);
    expect(keepsOnlyMyAudio(localStorage)).toBe(false);
  });

  it('is remembered on the device once turned on', () => {
    const first = renderHook(() => useOnlyMyAudio());

    act(() => first.result.current.change(true));
    const later = renderHook(() => useOnlyMyAudio());

    expect(first.result.current.onlyMine).toBe(true);
    expect(later.result.current.onlyMine).toBe(true);
    expect(keepsOnlyMyAudio(localStorage)).toBe(true);
  });

  it('forgets it once turned off again', () => {
    const { result } = renderHook(() => useOnlyMyAudio());

    act(() => result.current.change(true));
    act(() => result.current.change(false));

    expect(result.current.onlyMine).toBe(false);
    expect(keepsOnlyMyAudio(localStorage)).toBe(false);
  });

  it('keeps every track on a device with no store', () => {
    expect(keepsOnlyMyAudio(null)).toBe(false);
  });
});
