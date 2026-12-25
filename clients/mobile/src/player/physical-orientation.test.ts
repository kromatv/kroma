import { describe, expect, it } from 'vitest';
import type { ScreenSide } from '../../modules/screen-turn';
import { physicalOrientation, steadyPosture, systemTurn } from './physical-orientation';

describe('physical phone posture', () => {
  it.each([
    [{ x: 0, y: -1, z: 0 }, 'portrait'],
    [{ x: 0, y: 1, z: 0 }, 'portrait'],
    [{ x: -1, y: 0, z: 0 }, 'landscape'],
    [{ x: 1, y: 0, z: 0 }, 'landscape'],
    [{ x: 0.7, y: 0.3, z: 0.4 }, 'landscape'],
    [{ x: 0.3, y: 0.7, z: 0.4 }, 'portrait'],
  ] as const)('classifies a stable device axis: %j', (measurement, expected) => {
    expect(physicalOrientation(measurement)).toBe(expected);
  });

  it.each([
    { x: 0, y: 0, z: 1 },
    { x: 0, y: 0, z: -1 },
    { x: 0.4, y: 0.3, z: 0.86 },
    { x: 0.7, y: 0.7, z: 0 },
    { x: 0.64, y: 0.4, z: 0 },
    { x: 0.4, y: 0.64, z: 0 },
    { x: 0.75, y: 0.6, z: 0 },
    { x: 0.6, y: 0.75, z: 0 },
    { x: 0.1, y: 0.1, z: 0.1 },
    { x: 2, y: 0, z: 0 },
  ])('holds the previous posture for flat, diagonal, or moving samples: %j', (measurement) => {
    expect(physicalOrientation(measurement)).toBeNull();
  });
});

describe('a posture that holds', () => {
  const UPRIGHT = { x: 0, y: -1, z: 0 };
  const ON_ITS_SIDE = { x: 1, y: 0, z: 0 };
  const FLAT = { x: 0, y: 0, z: 1 };

  it('is told once, after three samples in a row', () => {
    const read = steadyPosture(() => true);

    const told = [UPRIGHT, UPRIGHT, UPRIGHT, UPRIGHT].map(read);

    expect(told).toEqual([null, null, 'portrait', null]);
  });

  it('starts over when a sample disagrees or says nothing', () => {
    const read = steadyPosture(() => true);

    const told = [UPRIGHT, UPRIGHT, ON_ITS_SIDE, UPRIGHT, UPRIGHT, FLAT, UPRIGHT, UPRIGHT].map(
      read,
    );

    expect(told.every((posture) => posture === null)).toBe(true);
  });

  it('is told again once the phone has turned and turned back', () => {
    const read = steadyPosture(() => true);
    const thrice = (sample: typeof UPRIGHT) => [sample, sample, sample].map(read).at(-1);

    expect([UPRIGHT, ON_ITS_SIDE, FLAT, UPRIGHT].map(thrice)).toEqual([
      'portrait',
      'landscape',
      null,
      'portrait',
    ]);
  });

  it('is not told while the system turns the screen to no such side', () => {
    const read = steadyPosture((posture) => posture === 'portrait');
    const thrice = (sample: typeof UPRIGHT) => [sample, sample, sample].map(read).at(-1);

    expect([UPRIGHT, ON_ITS_SIDE, UPRIGHT].map(thrice)).toEqual(['portrait', null, null]);
  });
});

function phoneSaying(first: ScreenSide) {
  const phone = { side: first };
  return { phone, follows: systemTurn(() => phone.side) };
}

describe('the postures the system turns the screen to', () => {
  it('are both where the screen follows the phone', () => {
    const { follows } = phoneSaying('any');

    expect([follows('landscape'), follows('portrait')]).toEqual([true, true]);
  });

  it('are none on an Android phone with auto-rotate off', () => {
    const { follows } = phoneSaying(null);

    expect([follows('landscape'), follows('portrait')]).toEqual([false, false]);
  });

  it('are the one an iPhone is held on, which stays upright under the rotation lock', () => {
    const { phone, follows } = phoneSaying('portrait');

    const locked = follows('landscape');
    phone.side = 'landscape';

    expect(locked).toBe(false);
    expect(follows('landscape')).toBe(true);
  });

  it('stay the last one held as the app turns its own screen', () => {
    const { phone, follows } = phoneSaying('landscape');

    phone.side = 'portrait';

    expect([follows('landscape'), follows('portrait')]).toEqual([true, true]);
  });

  it('do not turn upright a player that a button opened under the lock', () => {
    const { phone, follows } = phoneSaying('portrait');
    follows('portrait');

    phone.side = 'landscape';
    const onItsSide = follows('landscape');

    expect(onItsSide).toBe(true);
    expect(follows('portrait')).toBe(false);
  });
});
