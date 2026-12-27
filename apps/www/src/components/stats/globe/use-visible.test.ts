// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { watchByHand } from '#site/lib/watcher.fixture';
import { useVisible } from './use-visible.hook';

function onScreen(element: HTMLElement | null) {
  const target = { current: element };
  return renderHook(() => useVisible(target));
}

describe('useVisible', () => {
  it('calls the element visible until told otherwise', () => {
    const { leave } = watchByHand();
    const { result } = onScreen(document.createElement('div'));
    expect(result.current).toBe(true);

    act(() => leave());

    expect(result.current).toBe(false);
  });

  it('watches nothing when the ref holds no element', () => {
    const { leave } = watchByHand();
    const { result } = onScreen(null);

    act(() => leave());

    expect(result.current).toBe(true);
  });

  it('stops watching when the globe goes away', () => {
    const { forget } = watchByHand();

    onScreen(document.createElement('div')).unmount();

    expect(forget).toHaveBeenCalledTimes(1);
  });
});
