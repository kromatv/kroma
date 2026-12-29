import { describe, expect, it } from 'vitest';
import { atRest, movedTo, settled, turnedTo } from './slides';

const FIVE = 5;
const start = atRest({ place: 0, index: 0 }, FIVE);

describe('the slides of a slideshow', () => {
  it('goes one place on for a later slide, however far it is', () => {
    expect(turnedTo(start, 3)).toMatchObject({ place: 1, index: 3 });
  });

  it('goes on from the last slide to the first, and back again', () => {
    const last = turnedTo(start, 4);
    const around = turnedTo(last, 0);

    expect(last.place).toBe(-1);
    expect(around.place).toBe(0);
  });

  it('takes the slide next to the one a finger let go of', () => {
    expect(movedTo(start, -1)).toMatchObject({ place: -1, index: 4 });
    expect(movedTo(start, 1)).toMatchObject({ place: 1, index: 1 });
  });

  it('draws the slide in view between its two neighbours', () => {
    expect(start.drawn).toEqual([
      { place: -1, index: 4 },
      { place: 0, index: 0 },
      { place: 1, index: 1 },
    ]);
  });

  it('draws nothing more for a neighbour while it turns to it', () => {
    expect(turnedTo(start, 1).drawn).toEqual(start.drawn);
  });

  it('keeps the slide it was turned from where it stood', () => {
    expect(turnedTo(start, 3).drawn).toEqual([
      { place: -1, index: 4 },
      { place: 0, index: 0 },
      { place: 1, index: 3 },
    ]);
  });

  it('keeps every slide it came past until it is at rest', () => {
    const twoOn = turnedTo(turnedTo(start, 1), 2);

    expect(twoOn.drawn.map(({ place }) => place)).toEqual([-1, 0, 1, 2]);
    expect(settled(twoOn).drawn.map(({ place }) => place)).toEqual([1, 2, 3]);
  });

  it('puts the neighbours of the slide it was turned to beside it at rest', () => {
    expect(settled(turnedTo(start, 3)).drawn).toEqual([
      { place: 0, index: 2 },
      { place: 1, index: 3 },
      { place: 2, index: 4 },
    ]);
  });

  it('changes nothing at rest', () => {
    expect(settled(start)).toBe(start);
  });

  it('draws a lone slide by itself', () => {
    expect(atRest({ place: 0, index: 0 }, 1).drawn).toEqual([{ place: 0, index: 0 }]);
  });
});
