import { describe, expect, it } from 'vitest';
import { flightOver } from './flight';

const HOME = { left: 1000, top: 200, width: 400, height: 600 };

describe('the flight of a picture', () => {
  it('starts whole inside a tile of the same shape', () => {
    const tile = { left: 100, top: 400, width: 200, height: 300 };

    expect(flightOver(tile, HOME, 400)).toEqual({ x: -1000, y: 50, scale: 0.5 });
  });

  it('starts at the top of a control that also holds a caption', () => {
    const captioned = { left: 100, top: 400, width: 200, height: 380 };

    expect(flightOver(captioned, HOME, 400)).toEqual({ x: -1000, y: 50, scale: 0.5 });
  });

  it('is told in the px the picture is laid out in, on a page drawn at half its size', () => {
    const tile = { left: 100, top: 400, width: 200, height: 300 };

    expect(flightOver(tile, HOME, 800)).toEqual({ x: -2000, y: 100, scale: 0.5 });
  });
});
