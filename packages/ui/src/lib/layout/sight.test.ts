import { describe, expect, it } from 'vitest';
import { isInSight } from './sight';

const WINDOW = { width: 400, height: 800 };

const at = (x: number, y: number) => isInSight({ x, y, width: 400, height: 600 }, WINDOW);

describe('isInSight', () => {
  it('asks for half of a box, above the window as below it', () => {
    expect([at(0, 500), at(0, 501)]).toEqual([true, false]);
    expect([at(0, -300), at(0, -301)]).toEqual([true, false]);
  });

  it('asks for half of a box on both sides too', () => {
    expect([at(200, 0), at(201, 0)]).toEqual([true, false]);
    expect([at(-200, 0), at(-201, 0)]).toEqual([true, false]);
  });

  it('counts what is out of the window both ways', () => {
    expect(at(150, 400)).toBe(false);
  });

  it('never sees a box that is wholly out, however far', () => {
    expect([at(-900, -900), at(900, 900)]).toEqual([false, false]);
  });

  it('counts a view with no size yet as seen', () => {
    expect(isInSight({ x: 0, y: 0, width: 0, height: 0 }, WINDOW)).toBe(true);
  });
});
