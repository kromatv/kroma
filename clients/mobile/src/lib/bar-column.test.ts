import { describe, expect, it } from 'vitest';
import { barColumnOf, logicalSide, roomBeside, tabBarKind } from './bar-column';

describe('barColumnOf', () => {
  it('finds the column beside a closed iPhone Duo on its right', () => {
    expect(barColumnOf({ left: 0, right: 84 }, 'ios')).toEqual({ edge: 'right', width: 84 });
  });

  it('finds a column on the left', () => {
    expect(barColumnOf({ left: 84, right: 0 }, 'ios')).toEqual({ edge: 'left', width: 84 });
  });

  it('finds none on a phone held sideways, inset on both sides', () => {
    expect(barColumnOf({ left: 59, right: 59 }, 'ios')).toBeNull();
  });

  it('finds none on a screen inset on neither side', () => {
    expect(barColumnOf({ left: 0, right: 0 }, 'ios')).toBeNull();
  });

  it('finds none off iOS, where one side inset is a navigation bar', () => {
    expect(barColumnOf({ left: 0, right: 48 }, 'android')).toBeNull();
  });
});

describe('logicalSide', () => {
  it('reads the right edge as the end left to right', () => {
    expect(logicalSide('right', 'ltr')).toBe('end');
  });

  it('reads the right edge as the start right to left', () => {
    expect(logicalSide('right', 'rtl')).toBe('start');
  });

  it('reads the left edge as the start left to right and the end right to left', () => {
    expect([logicalSide('left', 'ltr'), logicalSide('left', 'rtl')]).toEqual(['start', 'end']);
  });
});

describe('roomBeside', () => {
  it('gives the sidebar the start where there is no column', () => {
    expect(roomBeside(81, null, 'ltr')).toEqual({ start: 81, end: 0 });
  });

  it('gives the column on the right the end left to right', () => {
    expect(roomBeside(0, { edge: 'right', width: 84 }, 'ltr')).toEqual({ start: 0, end: 84 });
  });

  it('gives the column on the right the start right to left', () => {
    expect(roomBeside(0, { edge: 'right', width: 84 }, 'rtl')).toEqual({ start: 84, end: 0 });
  });
});

describe('tabBarKind', () => {
  it('stands the tabs in the bar column wherever there is one', () => {
    expect(tabBarKind({ column: { edge: 'right', width: 84 }, narrow: true })).toBe('side');
  });

  it('floats the pill under the page on a narrow screen', () => {
    expect(tabBarKind({ column: null, narrow: true })).toBe('pill');
  });

  it('opens the sidebar beside the page on a wide screen', () => {
    expect(tabBarKind({ column: null, narrow: false })).toBe('sidebar');
  });
});
