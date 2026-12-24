import { describe, expect, it } from 'vitest';
import { WHOLE_FRAME } from './frame';
import { letterboxed } from './frame.fixture';
import { ambientPicture, type AmbientOptions, ambientStep } from './step';
import { edgeZones } from './zones';

const OPTIONS: AmbientOptions = {
  zones: edgeZones({ across: 4, down: 2, depth: 0.2 }),
  intensity: 'moderate',
};
const SCOPE = letterboxed(9, [200, 40, 40]);

describe('ambientStep', () => {
  it('colours the top zones from the picture, not from the bars above it', () => {
    const state = ambientStep(null, { frame: SCOPE, at: 0 }, OPTIONS);

    expect(state.colors[0]?.[0]).toBeGreaterThan(0.5);
  });

  it('shows the whole frame until the bars have held', () => {
    const first = ambientStep(null, { frame: SCOPE, at: 0 }, OPTIONS);

    expect(ambientPicture(first)).toEqual(WHOLE_FRAME);
  });

  it('shows the picture inside the bars once they have held', () => {
    let state = ambientStep(null, { frame: SCOPE, at: 0 }, OPTIONS);
    state = ambientStep(state, { frame: SCOPE, at: 3000 }, OPTIONS);

    expect(ambientPicture(state)).toEqual({ x: 0, y: 0.125, w: 1, h: 0.75 });
  });

  it('eases toward a small change by the time between frames', () => {
    const red = ambientStep(null, { frame: SCOPE, at: 60_000 }, OPTIONS);
    const redder = letterboxed(9, [230, 30, 30]);

    const next = ambientStep(red, { frame: redder, at: 60_050 }, OPTIONS);

    expect(next.colors[0]?.[0]).toBeGreaterThan(red.colors[0]?.[0] ?? 1);
    expect(next.colors[0]?.[0]).toBeLessThan(next.seen[0]?.[0] ?? 0);
  });

  it('takes the colours of a new shot at once', () => {
    const red = ambientStep(null, { frame: SCOPE, at: 0 }, OPTIONS);
    const blue = letterboxed(9, [40, 40, 200]);

    const next = ambientStep(red, { frame: blue, at: 50 }, OPTIONS);

    expect(next.colors).toEqual(next.seen);
  });

  it('puts the lights out on a black frame', () => {
    const state = ambientStep(null, { frame: letterboxed(0, [0, 0, 0]), at: 0 }, OPTIONS);

    expect(state.colors.every((color) => color.every((channel) => channel === 0))).toBe(true);
  });

  it('has no picture to show before the first frame', () => {
    expect(ambientPicture(null)).toEqual(WHOLE_FRAME);
  });
});
