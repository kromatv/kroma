import { describe, expect, it } from 'vitest';
import { showsRail } from './rail-room';

describe('showsRail', () => {
  it('draws the rail on a wide page over many titles and letters', () => {
    expect(showsRail({ wide: true, titles: 24, letters: 2 })).toBe(true);
  });

  it.each([
    { wide: false, titles: 200, letters: 26 },
    { wide: true, titles: 23, letters: 26 },
    { wide: true, titles: 200, letters: 1 },
  ])('leaves it out for %o', (room) => {
    expect(showsRail(room)).toBe(false);
  });
});
