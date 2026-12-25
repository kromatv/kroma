import { act, cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { webDocument } from './lib/dom/dom';
import { createInputTestHost } from './testing-input';

/** An input host whose press guard is clear again once each test has unmounted.
 *  Its `pressFree` presses a key and leaves the guard clear behind it. */
export function inputHost(options?: Parameters<typeof createInputTestHost>[0]) {
  const host = createInputTestHost(options);
  afterEach(() => {
    cleanup();
    host.clearPressGuard();
  });
  const pressFree = (key: string) => {
    press(key);
    host.clearPressGuard();
  };
  return { ...host, pressFree };
}

/** Presses a key of the remote, where the spatial navigator listens. */
export function press(key: string): void {
  act(() => {
    webDocument()?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

/** Presses keys one after the other, each on the element that then holds the focus. */
export function pressFocused(...keys: string[]): void {
  for (const key of keys) {
    act(() => {
      const page = webDocument();
      (page?.activeElement ?? page?.body)?.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
    });
  }
}
