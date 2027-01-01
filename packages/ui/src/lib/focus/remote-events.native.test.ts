import { Directions } from '@kromatv/spatial-nav';
import type { HWEvent } from 'react-native';
import { describe, expect, it } from 'vitest';
import { directionsOf, heldDirection } from './remote-events';

const { UP, DOWN, LEFT, RIGHT, ENTER, RELEASE, HOLD } = Directions;

const event = (eventType: string, eventKeyAction?: number): HWEvent => ({
  eventType,
  eventKeyAction,
});

describe('what a remote event says to the navigator', () => {
  it.each([
    ['up', UP],
    ['down', DOWN],
    ['left', LEFT],
    ['right', RIGHT],
    ['swipeUp', UP],
    ['swipeDown', DOWN],
    ['swipeLeft', LEFT],
    ['swipeRight', RIGHT],
  ])('%s is a step', (type, direction) => {
    expect(directionsOf(event(type, 1))).toEqual([direction]);
    expect(heldDirection(event(type))).toBeUndefined();
  });

  it.each([
    ['longUp', UP],
    ['longDown', DOWN],
    ['longLeft', LEFT],
    ['longRight', RIGHT],
  ])('%s holds a direction, and is no step', (type, direction) => {
    expect(heldDirection(event(type))).toBe(direction);
    expect(directionsOf(event(type))).toEqual([]);
  });

  it('is a whole press for Select', () => {
    expect(directionsOf(event('select', 1))).toEqual([ENTER, RELEASE]);
  });

  it('is a hold, then its release, for a long Select', () => {
    expect(directionsOf(event('longSelect', 0))).toEqual([HOLD]);
    expect(directionsOf(event('longSelect', 1))).toEqual([RELEASE]);
  });

  it('is nothing for a key with no direction', () => {
    expect(directionsOf(event('menu', 0))).toEqual([]);
  });
});
