// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { Dimensions } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { ANCHOR_GAP } from './anchor';
import {
  followWindow,
  PANEL_SHELL,
  useActiveDescendant,
  useAnchoredPlacement,
  useTriggerFocus,
  useTriggerKeys,
  viewport,
} from './anchored-panel';

function nativeView(box: { left: number; top: number; width: number; height: number }) {
  return {
    focus: vi.fn(),
    measureInWindow: (into: (x: number, y: number, width: number, height: number) => void) =>
      into(box.left, box.top, box.width, box.height),
  };
}

const TRIGGER = { left: 40, top: 100, width: 200, height: 30 };

describe('an anchored panel under Metro resolution', () => {
  it('rides the screen with absolute, the closest thing React Native has to fixed', () => {
    expect(PANEL_SHELL.position).toBe('absolute');
  });

  it('places the panel from measureInWindow', () => {
    const anchor = { current: nativeView(TRIGGER) };

    const { result } = renderHook(() =>
      useAnchoredPlacement(anchor, { minWidth: 180, maxHeight: 320 }),
    );

    expect(result.current).toMatchObject({ left: 40, top: 130 + ANCHOR_GAP, width: 180 });
  });

  it('drops a measure that answers once another place was asked for', () => {
    const answers: ((...box: number[]) => void)[] = [];
    const anchor = { current: { measureInWindow: answers.push.bind(answers) } };
    const { result, rerender } = renderHook(
      (minWidth) => useAnchoredPlacement(anchor, { minWidth, maxHeight: 320 }),
      { initialProps: 180 },
    );
    rerender(240);

    act(() => answers[0]?.(40, 100, 200, 30));
    const late = result.current;
    act(() => answers[1]?.(40, 100, 200, 30));

    expect([late, result.current?.width]).toEqual([null, 240]);
  });

  it('follows the window React Native reports where there is no page', () => {
    vi.stubGlobal('window', undefined);
    const size = { width: 0, height: 0, scale: 1, fontScale: 1 };
    const get = vi.spyOn(Dimensions, 'get').mockReturnValue(size);
    const remove = vi.fn();
    const heard = Object.assign(
      Dimensions.addEventListener('change', () => {}),
      { remove },
    );
    const turned = vi.spyOn(Dimensions, 'addEventListener').mockReturnValue(heard);
    const settle = vi.fn(viewport);

    const stop = followWindow(settle);
    get.mockReturnValue({ ...size, width: 1920, height: 1080 });
    turned.mock.lastCall?.[1]({ window: size, screen: size });
    stop();

    expect(settle.mock.results.map(({ value }) => value)).toEqual([
      null,
      { width: 1920, height: 1080 },
    ]);
    expect(remove).toHaveBeenCalledOnce();
  });

  it('focuses the trigger through the handle the view exposes', () => {
    const view = nativeView(TRIGGER);

    renderHook(() => useTriggerFocus({ current: view }));

    expect(view.focus).toHaveBeenCalledTimes(1);
  });

  it('stands down from the aria wiring a view cannot carry', () => {
    const anchor = { current: nativeView(TRIGGER) };

    const wire = () => {
      renderHook(() =>
        useTriggerKeys(anchor, { listId: 'panel-list', haspopup: 'listbox', onKeyDown: vi.fn() }),
      );
      renderHook(() => useActiveDescendant(anchor, 'panel-0'));
    };

    expect(wire).not.toThrow();
  });
});
