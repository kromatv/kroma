import { describe, expect, it } from 'vitest';
import { calendarWidth } from './calendar-width';

describe('calendarWidth', () => {
  it('is seven cells for one month', () => {
    expect(calendarWidth({ size: 'md', numberOfMonths: 1, weekNumbers: false })).toBe(350);
  });

  it('keeps the shell padding between two months', () => {
    expect(calendarWidth({ size: 'md', numberOfMonths: 2, weekNumbers: false })).toBe(722);
  });

  it('gives the week numbers a cell of their own', () => {
    expect(calendarWidth({ size: 'sm', numberOfMonths: 1, weekNumbers: true })).toBe(320);
  });
});
