import { describe, expect, it } from 'vitest';
import { parseRamps } from './veil-ramps';

describe('parseRamps', () => {
  it('reads angles, sides and stops, the first gradient on top', () => {
    expect(
      parseRamps(
        'linear-gradient(0deg, rgba(10, 10, 12, 0.8) 0%, transparent 60%), linear-gradient(to right, #0a0a0c, transparent)',
      ),
    ).toEqual([
      {
        angle: 0,
        stops: [
          { color: 'rgba(10, 10, 12, 0.8)', at: 0 },
          { color: 'transparent', at: 0.6 },
        ],
      },
      {
        angle: 90,
        stops: [
          { color: '#0a0a0c', at: null },
          { color: 'transparent', at: null },
        ],
      },
    ]);
  });

  it.each([
    ['to top', 0],
    ['to right', 90],
    ['to bottom', 180],
    ['to left', 270],
    ['-22.5deg', -22.5],
  ])('reads the direction %s', (direction, angle) => {
    const stops = [
      { color: 'black', at: null },
      { color: 'white', at: -0.1 },
    ];

    expect(parseRamps(`linear-gradient(${direction}, black, white -10%)`)).toEqual([
      { angle, stops },
    ]);
  });

  it('defaults to top-to-bottom when no direction is given', () => {
    expect(parseRamps('linear-gradient(black, white)')?.[0]?.angle).toBe(180);
  });

  it('refuses what a stretched bitmap cannot stand for', () => {
    expect(parseRamps('radial-gradient(black, white)')).toBeNull();
    expect(parseRamps('linear-gradient(black 12px, white)')).toBeNull();
    expect(parseRamps('linear-gradient(black 2em, white 3rem)')).toBeNull();
    expect(parseRamps('linear-gradient(black)')).toBeNull();
    expect(parseRamps('linear-gradient(45deg, black)')).toBeNull();
    expect(parseRamps('linear-gradient()')).toBeNull();
    expect(parseRamps('')).toBeNull();
  });

  it('refuses a list as soon as one of its layers is not a ramp', () => {
    expect(parseRamps('linear-gradient(black, white), radial-gradient(black, white)')).toBeNull();
  });
});
