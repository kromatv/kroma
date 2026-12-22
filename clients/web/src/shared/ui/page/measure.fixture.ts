import { layout } from '@kromatv/ui/testing';
import { act } from '@testing-library/react';

/** Makes every box on the page that waits for its own size `width` px wide:
 * jsdom measures nothing, and a grid draws no cell before it has a width. */
export function measure(width: number) {
  act(() => {
    for (const box of document.querySelectorAll('div')) {
      if (Reflect.get(box, '__reactLayoutHandler')) {
        layout(box, { width });
      }
    }
  });
}
