// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createFocusServices } from '#ui/lib/focus/focus-services';
import { useKeyPress } from './key-press.hook';

interface Control {
  active?: boolean;
  role?: string;
  mirrored?: boolean;
  tabbable?: boolean;
}

function control({ active = true, role = 'button', mirrored = false, tabbable }: Control = {}) {
  const press = { current: vi.fn() };
  const { mirror } = createFocusServices();
  vi.spyOn(mirror, 'isMirrored').mockReturnValue(mirrored);
  const { result } = renderHook(() => useKeyPress(active, role, press, mirror, tabbable));
  return { keys: result.current, press: press.current };
}

function typed(key: string) {
  return { nativeEvent: { key }, preventDefault: vi.fn() };
}

describe('the keys that press a control', () => {
  it.each(['Enter', ' '])('presses a view on "%s", and keeps the page still', (key) => {
    const { keys, press } = control();
    const event = typed(key);

    keys?.view?.onKeyDown(event);

    expect(press).toHaveBeenCalledOnce();
    expect(event.preventDefault).toHaveBeenCalledOnce();
  });

  it('leaves any other key alone', () => {
    const { keys, press } = control();
    const event = typed('a');

    keys?.view?.onKeyDown(event);

    expect(press).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('leaves a view the focus engine already presses alone', () => {
    const { keys, press } = control({ mirrored: true });

    keys?.view?.onKeyDown(typed('Enter'));

    expect(press).not.toHaveBeenCalled();
  });

  it.each([
    ['switch', ' ', 1],
    ['switch', 'Enter', 0],
    ['button', ' ', 0],
  ])(
    'presses a pressable %s on "%s" %i times, as the browser does the rest',
    (role, key, times) => {
      const { keys, press } = control({ role });

      keys?.pressable?.onKeyDown(typed(key));

      expect(press).toHaveBeenCalledTimes(times);
    },
  );

  it('answers nothing while it is off', () => {
    expect(control({ active: false }).keys).toBeNull();
  });

  it('is a tab stop unless told otherwise', () => {
    expect(control().keys?.view?.tabIndex).toBe(0);
    expect(control({ tabbable: false }).keys?.view?.tabIndex).toBe(-1);
  });
});
