import { describe, expect, it } from 'vitest';
import { lineGutters, roomOf } from './section-room';

const wideAt = (page: number) =>
  roomOf({ page, side: 0, gutters: { paddingStart: 0, paddingEnd: 0 } }).wide;

describe('the room of a section', () => {
  it('is what its page leaves between the margins', () => {
    const room = roomOf({ page: 390, side: 16, gutters: { paddingStart: 0, paddingEnd: 0 } });

    expect(room.width).toBe(358);
    expect(room.wide).toBe(false);
  });

  it('runs a row across the screen, its two ends in line with the page', () => {
    const { across } = roomOf({ page: 390, side: 16, gutters: { paddingStart: 0, paddingEnd: 4 } });

    expect(across.margin).toEqual({ marginHorizontal: -16 });
    expect(across.gutters).toEqual({ paddingStart: 16, paddingEnd: 20 });
  });

  it('runs a row that starts beside something else to the end of the screen alone', () => {
    const { beside } = roomOf({
      page: 1200,
      side: 40,
      gutters: { paddingStart: 0, paddingEnd: 0 },
    });

    expect(beside).toEqual({ margin: { marginEnd: -40 }, gutters: { paddingEnd: 40 } });
  });

  it('sets words beside pictures from an upright tablet up', () => {
    expect([679, 680].map(wideAt)).toEqual([false, true]);
  });
});

describe('the gutters of a line', () => {
  it('follow the reading direction', () => {
    const sides = { paddingLeft: 12, paddingRight: 30 };

    expect(lineGutters(sides, 'ltr')).toEqual({ paddingStart: 12, paddingEnd: 30 });
    expect(lineGutters(sides, 'rtl')).toEqual({ paddingStart: 30, paddingEnd: 12 });
  });

  it('are nothing where a shell gives none', () => {
    expect(lineGutters({ paddingLeft: '5%' }, 'ltr')).toEqual({ paddingStart: 0, paddingEnd: 0 });
  });
});
