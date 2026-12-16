import { describe, expect, it } from 'vitest';
import { arrowStep, pageAt, pageBy } from './pager';

const LEFT_TO_RIGHT = { back: 'left', ahead: 'right' } as const;
const RIGHT_TO_LEFT = { back: 'right', ahead: 'left' } as const;

describe('pageAt', () => {
  it('names the page a swipe has travelled more than half way to', () => {
    expect(pageAt(190, 390, 4)).toBe(0);
    expect(pageAt(200, 390, 4)).toBe(1);
  });

  it('reads an overscroll past either end as that end', () => {
    expect(pageAt(-40, 390, 4)).toBe(0);
    expect(pageAt(1700, 390, 4)).toBe(3);
  });

  it('stays on the first page before the pager has a width', () => {
    expect(pageAt(120, 0, 4)).toBe(0);
  });
});

describe('pageBy', () => {
  it('turns one page on', () => {
    expect(pageBy(1, 1, 4)).toBe(2);
  });

  it('returns to the first page after the last', () => {
    expect(pageBy(3, 1, 4)).toBe(0);
  });

  it('goes back to the last page from the first', () => {
    expect(pageBy(0, -1, 4)).toBe(3);
  });

  it('stays put with nothing to turn', () => {
    expect(pageBy(0, 1, 0)).toBe(0);
  });
});

describe('arrowStep', () => {
  it('walks ahead on the arrow pointing the way the line runs', () => {
    expect(arrowStep('ArrowRight', LEFT_TO_RIGHT)).toBe(1);
    expect(arrowStep('ArrowLeft', RIGHT_TO_LEFT)).toBe(1);
  });

  it('walks back on the arrow pointing against it', () => {
    expect(arrowStep('ArrowLeft', LEFT_TO_RIGHT)).toBe(-1);
    expect(arrowStep('ArrowRight', RIGHT_TO_LEFT)).toBe(-1);
  });

  it('leaves every other key to the page', () => {
    expect(arrowStep('ArrowDown', LEFT_TO_RIGHT)).toBe(0);
    expect(arrowStep('Enter', LEFT_TO_RIGHT)).toBe(0);
  });
});
