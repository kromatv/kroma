import { describe, expect, it } from 'vitest';
import { createPace } from './pace.ts';

const second = (pace: (elapsed: number) => number, elapsed: number) =>
  Array.from({ length: 24 }, () => pace(elapsed)).at(-1);

describe('createPace', () => {
  it('keeps the resolution while the frames come on time', () => {
    const pace = createPace(1);

    expect(second(pace, 16)).toBe(1);
    expect(second(pace, 24)).toBe(1);
  });

  it('lowers it only after a whole run of slow frames', () => {
    const pace = createPace(1);

    expect(pace(500)).toBe(1);
    expect(second(pace, 40)).toBe(0.75);
  });

  it('decides on every twenty-fourth frame, not before', () => {
    const pace = createPace(1);

    const scales = Array.from({ length: 48 }, () => pace(25));

    expect(scales.indexOf(0.75)).toBe(23);
    expect(scales.lastIndexOf(0.75)).toBe(46);
    expect(scales.at(-1)).toBe(0.5625);
  });

  it('takes a frame of 24 milliseconds as on time from the first one', () => {
    expect(second(createPace(1), 24)).toBe(1);
  });

  it('never goes under half', () => {
    const pace = createPace(1);
    second(pace, 90);
    second(pace, 90);
    second(pace, 90);

    expect(second(pace, 90)).toBe(0.5);
  });

  it('forgets a slow run once the device has caught up', () => {
    const pace = createPace(1);

    expect(second(pace, 40)).toBe(0.75);
    expect(second(pace, 8)).toBe(0.75);
  });
});
