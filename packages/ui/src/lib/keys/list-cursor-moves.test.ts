// @vitest-environment jsdom

import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useListCursorKeys } from './list-cursor-keys.hook';
import { PAGE } from './list-cursor-keys-types';

function listening(onBack?: () => void) {
  const heard = { onStep: vi.fn(), onChoose: vi.fn(), onClose: vi.fn() };
  const list = renderHook(() => useListCursorKeys({ ...heard, onBack, cursor: 'a' }));
  return { ...heard, list };
}

const passesOn = (key: string, more: KeyboardEventInit = {}) =>
  fireEvent.keyDown(document, { key, ...more });

describe('the keyboard cursor of a list', () => {
  it.each([
    ['ArrowUp', -1],
    ['ArrowDown', 1],
    ['PageUp', -PAGE],
    ['PageDown', PAGE],
  ])('moves on %s by %i', (key, by) => {
    const { onStep } = listening();

    const passed = passesOn(key);

    expect(onStep).toHaveBeenCalledExactlyOnceWith(by);
    expect(passed).toBe(false);
  });

  it.each([
    ['alone', {}, false],
    ['with Ctrl', { ctrlKey: true }, true],
    ['with Command', { metaKey: true }, true],
  ])('chooses on Enter %s', (_name, held, aside) => {
    const { onChoose, onStep } = listening();

    passesOn('Enter', held);

    expect(onChoose).toHaveBeenCalledExactlyOnceWith(aside);
    expect(onStep).not.toHaveBeenCalled();
  });

  it('closes on Escape, and keeps the key up from whoever else listens', () => {
    const { onClose } = listening();
    const others = vi.fn();
    document.body.addEventListener('keyup', others, { once: true });

    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.keyUp(document.body, { key: 'Escape' });
    const kept = others.mock.calls.length === 0;
    fireEvent.keyUp(document.body, { key: 'a' });

    expect(onClose).toHaveBeenCalledOnce();
    expect(kept).toBe(true);
    expect(others).toHaveBeenCalledOnce();
  });

  it('goes back on Backspace where the list has somewhere to go', () => {
    const onBack = vi.fn();
    listening(onBack);

    const passed = passesOn('Backspace');

    expect(onBack).toHaveBeenCalledOnce();
    expect(passed).toBe(false);
  });

  it('leaves Backspace to the field everywhere else', () => {
    const { onStep, onClose } = listening();

    expect(passesOn('Backspace')).toBe(true);
    expect(onStep).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves the keys to an input method that is composing', () => {
    const { onStep } = listening();

    expect(passesOn('ArrowDown', { isComposing: true })).toBe(true);
    expect(onStep).not.toHaveBeenCalled();
  });

  it('stops listening with its list', () => {
    const { onStep, list } = listening();

    list.unmount();

    expect(passesOn('ArrowDown')).toBe(true);
    expect(onStep).not.toHaveBeenCalled();
  });
});
