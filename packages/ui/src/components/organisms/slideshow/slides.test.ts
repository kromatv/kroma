import { describe, expect, it } from 'vitest';
import { movedTo, type Stand, slidesAround, turnedTo } from './slides';

const FIVE = 5;
const start: Stand = { place: 0, index: 0, from: null };

describe('the slides of a slideshow', () => {
  it('goes one place on for a later slide, however far it is', () => {
    expect(turnedTo(start, 3, FIVE)).toEqual({
      place: 1,
      index: 3,
      from: { place: 0, index: 0 },
    });
  });

  it('goes on from the last slide to the first, and back again', () => {
    const last = turnedTo(start, 4, FIVE);
    const around = turnedTo(last, 0, FIVE);

    expect(last.place).toBe(-1);
    expect(around.place).toBe(0);
  });

  it('takes the slide next to the one a finger let go of', () => {
    expect(movedTo(start, -1, FIVE)).toMatchObject({ place: -1, index: 4 });
    expect(movedTo(start, 1, FIVE)).toMatchObject({ place: 1, index: 1 });
  });

  it('draws the slide in view between its two neighbours', () => {
    expect(slidesAround(start, FIVE)).toEqual([
      { place: -1, index: 4 },
      { place: 0, index: 0 },
      { place: 1, index: 1 },
    ]);
  });

  it('keeps the slide it was turned from where it stood', () => {
    const jumped = turnedTo(start, 3, FIVE);

    expect(slidesAround(jumped, FIVE)).toEqual([
      { place: 0, index: 0 },
      { place: 1, index: 3 },
      { place: 2, index: 4 },
    ]);
  });

  it('draws a lone slide by itself', () => {
    expect(slidesAround(start, 1)).toEqual([{ place: 0, index: 0 }]);
  });
});
