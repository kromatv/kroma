import { describe, expect, it } from 'vitest';
import { lineScrollX } from './line-scroll.web';

describe('lineScrollX in a browser', () => {
  it('keeps a left to right offset as it is', () => {
    expect(lineScrollX(300, 'ltr')).toBe(300);
  });

  it('turns the negative offset of a right to left scroller into a distance from its start', () => {
    expect(lineScrollX(-300, 'rtl')).toBe(300);
  });

  it('turns a distance from the start back into the offset a right to left scroller takes', () => {
    expect(lineScrollX(lineScrollX(-120, 'rtl'), 'rtl')).toBe(-120);
  });

  it('answers zero, not negative zero, at the start of the line', () => {
    expect(Object.is(lineScrollX(0, 'rtl'), 0)).toBe(true);
  });
});
