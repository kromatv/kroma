// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { usePointing } from './use-pointing.hook';

function move(pointerType: string) {
  const event = new MouseEvent('pointermove', { clientX: innerWidth, clientY: innerHeight / 2 });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  dispatchEvent(event);
}

afterEach(cleanup);

describe('usePointing', () => {
  it('follows the mouse, until its scene is gone', () => {
    const { result, unmount } = renderHook(() => usePointing());

    move('mouse');
    expect(result.current.step(100)).toMatchObject({ x: 1, y: 0 });
    unmount();
    result.current.point(0.5, 0.5);
    move('mouse');

    expect(result.current.step(100).x).toBeCloseTo(0);
  });

  it('does not take a finger that scrolls for one that points', () => {
    const { result } = renderHook(() => usePointing());

    move('touch');

    expect(result.current.step(100).x).toBe(0);
  });
});
