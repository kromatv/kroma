import { act } from '@testing-library/react';
import { webDocument } from './lib/dom/dom';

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
