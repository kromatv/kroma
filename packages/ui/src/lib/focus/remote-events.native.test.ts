import { Directions } from '@kromatv/spatial-nav';
import type { HWEvent } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { directionsOf, heldDirection } from './remote-events';

const rn = vi.hoisted(() => ({ Platform: { OS: 'ios' } }));

vi.mock('react-native', () => rn);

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
    rn.Platform.OS = 'ios';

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

  it('is a whole press for Select on Apple TV, and one half at a time on Android', () => {
    rn.Platform.OS = 'ios';
    const apple = directionsOf(event('select', 1));
    rn.Platform.OS = 'android';
    const android = [directionsOf(event('select', 0)), directionsOf(event('select', 1))];

    expect(apple).toEqual([ENTER, RELEASE]);
    expect(android).toEqual([[ENTER], [RELEASE]]);
  });

  it('is a hold, then its release, for a long Select', () => {
    expect(directionsOf(event('longSelect', 0))).toEqual([HOLD]);
    expect(directionsOf(event('longSelect', 1))).toEqual([RELEASE]);
  });

  it('is nothing for the way up of an Android key, or a key with no direction', () => {
    rn.Platform.OS = 'android';

    expect(directionsOf(event('left', 1))).toEqual([]);
    expect(directionsOf(event('menu', 0))).toEqual([]);
  });
});
