import { describe, expect, it } from 'vitest';
import { type Ground, MAX_STOPS } from '../../design/icon-design';
import { groundAs, withOneMore } from './ground-kind';

const PLAIN: Ground = { kind: 'plain', ink: '#800000' };
const LINEAR: Ground = {
  kind: 'linear',
  stops: [
    { ink: '#FFFFFF', at: 1 },
    { ink: '#000000', at: 0 },
  ],
  angle: 90,
};

describe('groundAs', () => {
  it('leaves a ground of that kind as it is', () => {
    expect(groundAs('linear', LINEAR)).toBe(LINEAR);
  });

  it('keeps the first colour of a gradient made plain', () => {
    expect(groundAs('plain', LINEAR)).toEqual({ kind: 'plain', ink: '#000000' });
  });

  it('makes a gradient that has lost its colours black', () => {
    expect(groundAs('plain', { ...LINEAR, stops: [] })).toEqual({ kind: 'plain', ink: '#000000' });
  });

  it('spreads the same colours from the middle to the corners', () => {
    expect(groundAs('radial', LINEAR)).toEqual({
      kind: 'radial',
      stops: [
        { ink: '#000000', at: 0 },
        { ink: '#FFFFFF', at: 1 },
      ],
      x: 0.5,
      y: 0.5,
      reach: 0.71,
    });
  });

  it('gives a plain colour a lighter one to run to', () => {
    expect(groundAs('linear', PLAIN)).toEqual({
      kind: 'linear',
      stops: [
        { ink: '#800000', at: 0 },
        { ink: '#C06426', at: 1 },
      ],
      angle: 45,
    });
  });
});

describe('withOneMore', () => {
  it('mixes a colour into the middle of the widest gap', () => {
    const stops = [
      { ink: '#FFFFFF', at: 1 },
      { ink: '#000000', at: 0 },
      { ink: '#0000FF', at: 0.2 },
    ];

    expect(withOneMore(stops)).toEqual([
      { ink: '#000000', at: 0 },
      { ink: '#0000FF', at: 0.2 },
      { ink: '#8080FF', at: 0.6 },
      { ink: '#FFFFFF', at: 1 },
    ]);
  });

  it.each([
    [[0, 0.5, 0.6, 1], 0.25],
    [[0, 0.1, 0.8, 1], 0.45],
    [[0, 0.3, 0.4, 0.9, 1], 0.65],
  ])('finds the widest gap of %j wherever it is', (places, middle) => {
    const added = withOneMore(places.map((at) => ({ ink: '#000000', at })));

    const one = added.find(({ at }) => !places.includes(at));
    expect(added).toHaveLength(places.length + 1);
    expect(one?.at).toBeCloseTo(middle);
  });

  it('adds none to a full ramp, nor to a single colour', () => {
    const full = Array.from({ length: MAX_STOPS }, (_, at) => ({ ink: '#000000', at: at / 10 }));
    const alone = [{ ink: '#000000', at: 0 }];

    expect(withOneMore(full)).toEqual(full);
    expect(withOneMore(alone)).toEqual(alone);
  });
});
