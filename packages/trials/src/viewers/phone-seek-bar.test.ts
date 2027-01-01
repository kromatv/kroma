import { expect, it } from 'vitest';
import type { Thing } from '../apps/phone';
import { seekBarIn } from './phone-seek-bar';

function thing(name: string, [x, y, width, height]: readonly [number, number, number, number]) {
  return { name, place: { x, y, width, height } } satisfies Thing;
}

it('finds the bar of an upright phone over the line of the time', () => {
  const things = [
    thing('KROMA', [0, 0, 411, 914]),
    thing('11:03', [25, 15, 40, 20]),
    thing('2:15 / 10:00', [16, 365, 78, 16]),
    thing('Fullscreen', [363, 351, 44, 44]),
  ];

  const bar = seekBarIn(things);

  expect(bar).toEqual({ x: 16, y: 345, width: 379, height: 0 });
});

it('finds the bar of a film over the whole screen between its two times', () => {
  const things = [
    thing('KROMA', [0, 0, 1180, 820]),
    thing('2:15', [40, 760, 30, 20]),
    thing('10:00', [1100, 760, 40, 20]),
  ];

  const bar = seekBarIn(things);

  expect(bar).toEqual({ x: 40, y: 734, width: 1100, height: 0 });
});

it('finds no bar once the controls hid', () => {
  const things = [thing('KROMA', [0, 0, 411, 914]), thing('11:03', [25, 15, 40, 20])];

  const bar = seekBarIn(things);

  expect(bar).toBeUndefined();
});
