import type { FocusBox } from './focus-here';

export type { FocusBox };

type Measurable = { getBoundingClientRect(): { top: number; left: number; height: number } };

export function createFocusProbe() {
  let held: Measurable | null = null;
  let seq = 0;

  function measurable(view: unknown): view is Measurable {
    return typeof (view as Measurable | null)?.getBoundingClientRect === 'function';
  }

  function noteFocus(view: unknown): void {
    held = measurable(view) ? view : null;
    seq += 1;
  }

  function focusSeq(): number {
    return seq;
  }

  // Measured when asked: the list it sits in may have scrolled since the focus.
  function focusBox(): FocusBox | null {
    if (!held) {
      return null;
    }
    const { top, left, height } = held.getBoundingClientRect();
    return { top, left, height };
  }

  return { noteFocus, seq: focusSeq, box: focusBox };
}
