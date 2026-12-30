// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createInputSource } from './input-source';

describe('input source ownership', () => {
  it('tracks pointer input until a key takes over', () => {
    const source = createInputSource();
    const stop = source.retain();
    try {
      expect(source.pointerDriving()).toBe(false);
      for (const kind of ['mousemove', 'wheel', 'pointerdown']) {
        window.dispatchEvent(new Event(kind));
        expect(source.pointerDriving()).toBe(true);
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
        expect(source.pointerDriving()).toBe(false);
      }
    } finally {
      stop();
    }
  });

  it('starts as if the pointer drove when the host asks for it', () => {
    const source = createInputSource({ pointerFirst: true });
    const stop = source.retain();

    expect(source.focusHidden()).toBe(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));

    expect(source.focusHidden()).toBe(false);

    stop();

    expect(source.focusHidden()).toBe(true);
  });

  it('remembers whether the last key walked the focus', () => {
    const source = createInputSource();
    const stop = source.retain();
    const after = (event: Event) => {
      window.dispatchEvent(event);
      return source.focusWalked();
    };
    try {
      expect(source.focusWalked()).toBe(false);
      expect(after(new KeyboardEvent('keydown', { key: 'Tab' }))).toBe(true);
      expect(after(new KeyboardEvent('keydown', { key: 'Escape' }))).toBe(false);
      expect(after(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))).toBe(true);
      expect(after(new Event('pointerdown'))).toBe(false);
      expect(after(new KeyboardEvent('keydown', { key: 'Tab', metaKey: true }))).toBe(false);
    } finally {
      stop();
    }
  });

  it('keeps nested hosts listening until their last lease ends', () => {
    const source = createInputSource();
    const first = source.retain();
    const second = source.retain();
    first();
    first();
    window.dispatchEvent(new Event('wheel'));
    expect(source.pointerDriving()).toBe(true);
    second();
    expect(source.pointerDriving()).toBe(false);
    window.dispatchEvent(new Event('wheel'));
    expect(source.pointerDriving()).toBe(false);
  });

  it('starts a fresh root independently and removes only its own listeners', () => {
    const first = createInputSource();
    const stopFirst = first.retain();
    window.dispatchEvent(new Event('mousemove'));
    const second = createInputSource();
    expect(second.pointerDriving()).toBe(false);
    const stopSecond = second.retain();
    stopFirst();
    window.dispatchEvent(new Event('pointerdown'));
    expect(first.pointerDriving()).toBe(false);
    expect(second.pointerDriving()).toBe(true);
    stopSecond();
  });
});
