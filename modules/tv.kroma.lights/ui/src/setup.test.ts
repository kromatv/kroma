import { describe, expect, it } from 'vitest';
import type { Bridge, Placed, Rule } from './api.gen';
import { nextStep, setupOf } from './setup';

const BRIDGE: Bridge = { id: 'b1', name: 'Hue', address: '192.168.1.20' };

const UNPLACED: Placed = { id: 'd1', name: 'TV', room: null, seenAt: 1 };

const RULE: Rule = {
  id: 1,
  room: 'Salon',
  event: 'started',
  light: 'g1',
  lightName: 'Salon',
  brightness: 10,
  seconds: 3,
};

describe('setupOf', () => {
  it('starts an account with nothing done', () => {
    expect(setupOf(null, [UNPLACED], [])).toEqual({
      paired: false,
      placed: false,
      dressed: false,
    });
  });

  it('counts a television placed once one of them has a room', () => {
    const devices = [UNPLACED, { ...UNPLACED, id: 'd2', room: 'Salon' }];

    expect(setupOf(BRIDGE, devices, [RULE])).toEqual({
      paired: true,
      placed: true,
      dressed: true,
    });
  });
});

describe('nextStep', () => {
  it('points at the first step left, counted from one', () => {
    expect(nextStep({ paired: false, placed: true, dressed: true })).toBe(1);
    expect(nextStep({ paired: true, placed: false, dressed: false })).toBe(2);
    expect(nextStep({ paired: true, placed: true, dressed: false })).toBe(3);
  });

  it('has no step left once all three are done', () => {
    expect(nextStep({ paired: true, placed: true, dressed: true })).toBeNull();
  });
});
