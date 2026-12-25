// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { type SeekDeps, useSeekGesture } from './use-seek-gesture.hook';

function gesture(over: Partial<SeekDeps> = {}) {
  const seekTo = over.seekTo ?? vi.fn();
  const deps: SeekDeps = {
    duration: () => 1000,
    seekTo,
    ...over,
  };
  const view = renderHook(() => useSeekGesture(deps));
  return { ...view, seekTo: seekTo as ReturnType<typeof vi.fn> };
}

describe('useSeekGesture scrub (pointer drag)', () => {
  it('scrub previews an absolute clamped position and commit issues the seek', () => {
    const { result, seekTo } = gesture({ duration: () => 1000 });
    act(() => result.current.scrubPreview(500));
    expect(result.current.seekPreview).toBe(500);
    act(() => result.current.scrubPreview(5000)); // clamps to duration-1
    expect(result.current.seekPreview).toBe(999);
    act(() => result.current.scrubCommit());
    expect(seekTo).toHaveBeenCalledWith(999);
    expect(result.current.seekPreview).toBeNull();
  });

  it('with an unknown duration (0) scrub only floors at 0', () => {
    const { result } = gesture({ duration: () => 0 });
    act(() => result.current.scrubPreview(-50));
    expect(result.current.seekPreview).toBe(0);
    act(() => result.current.scrubPreview(42));
    expect(result.current.seekPreview).toBe(42);
  });
});

describe('useSeekGesture dropping a preview', () => {
  it('forgets the spot, so a commit seeks nowhere', () => {
    const { result, seekTo } = gesture();
    act(() => result.current.scrubPreview(500));

    act(() => result.current.scrubPreview(null));
    act(() => result.current.scrubCommit());

    expect(result.current.seekPreview).toBeNull();
    expect(seekTo).not.toHaveBeenCalled();
  });
});

describe('useSeekGesture commit with nothing pending', () => {
  it('seeks nowhere when no scrub is in flight', () => {
    const { result, seekTo } = gesture();
    act(() => result.current.scrubCommit());
    expect(seekTo).not.toHaveBeenCalled();
    expect(result.current.seekPreview).toBeNull();
  });
});

describe('useSeekGesture unmount flush', () => {
  it('flushes a pending preview as a seek when unmounted mid-gesture', () => {
    const seekTo = vi.fn();
    const { result, unmount } = gesture({ seekTo });
    act(() => result.current.scrubPreview(300));
    unmount();
    expect(seekTo).toHaveBeenCalledWith(300);
  });
});
