// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { canHover, useHover } from './use-hover.hook';

afterEach(cleanup);

const from = (pointerType: string) => ({ nativeEvent: { pointerType } });

function hovering() {
  const { result } = renderHook(() => useHover());
  return {
    enter: (pointerType: string) =>
      act(() => result.current.hoverProps.onPointerEnter(from(pointerType))),
    leave: (pointerType: string) =>
      act(() => result.current.hoverProps.onPointerLeave(from(pointerType))),
    hovered: () => result.current.hovered,
  };
}

describe('useHover', () => {
  it.each([
    ['hovers under a mouse', 'mouse', true],
    ['hovers under a pen', 'pen', true],
    ['never hovers under a finger', 'touch', false],
  ])('%s', (_case, pointerType, hovers) => {
    const frame = hovering();

    frame.enter(pointerType);

    expect(frame.hovered()).toBe(hovers);
  });

  it('keeps a mouse hover when a finger lifts off the same element', () => {
    const frame = hovering();

    frame.enter('mouse');
    frame.leave('touch');

    expect(frame.hovered()).toBe(true);
  });

  it('ends when the mouse leaves', () => {
    const frame = hovering();

    frame.enter('mouse');
    frame.leave('mouse');

    expect(frame.hovered()).toBe(false);
  });
});

describe('canHover', () => {
  it('reads the type a DOM listener is handed', () => {
    expect(canHover({ pointerType: 'touch' })).toBe(false);
    expect(canHover({ pointerType: 'mouse' })).toBe(true);
  });

  it('counts an event that names no pointer as one that hovers', () => {
    expect(canHover(undefined)).toBe(true);
    expect(canHover({})).toBe(true);
  });
});
