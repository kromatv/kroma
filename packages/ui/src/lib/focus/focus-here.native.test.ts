import { describe, expect, it } from 'vitest';
import { createFocusProbe } from './focus-here';

describe('focus-here (native)', () => {
  it('reports no box, whatever it is told holds the focus', () => {
    expect(focusBox()).toBeNull();
    noteFocus({ getBoundingClientRect: () => ({ top: 1, left: 2, height: 3 }) });
    expect(focusBox()).toBeNull();
  });

  it('never moves the sequence, so no walk reads a move that did not happen', () => {
    const start = focusSeq();
    noteFocus({});
    noteFocus(null);
    expect(focusSeq()).toBe(start);
  });

  it('takes any focus target without complaining', () => {
    expect(() => noteFocus(undefined)).not.toThrow();
  });
});

const { box: focusBox, seq: focusSeq, noteFocus } = createFocusProbe();
