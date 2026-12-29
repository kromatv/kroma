import { Animated } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { ease } from './ease';
import { type Rest, settle } from './settle';

const glide = { ms: 200, easing: ease.out };

function standing(at: number) {
  const rest: Rest = { current: at };
  return { value: new Animated.Value(at), rest };
}

/** An animation that lasts until `end`, or until it is stopped. */
function underWay() {
  const heard: Animated.EndCallback[] = [];
  const end = (result: Animated.EndResult) => heard.pop()?.(result);
  const stop = vi.fn(() => end({ finished: false }));
  const anim = {
    start: (hear?: Animated.EndCallback) => void (hear && heard.push(hear)),
    stop,
    reset: vi.fn(),
  };
  return { end, stop, timing: vi.spyOn(Animated, 'timing').mockReturnValue(anim) };
}

describe('a value taken to a new place', () => {
  it('starts nothing when it rests there already', () => {
    const timing = vi.spyOn(Animated, 'timing');
    const { value, rest } = standing(1);

    settle(value, rest, { to: 1, ...glide });

    expect(timing).not.toHaveBeenCalled();
  });

  it('jumps when it is given no time', () => {
    const timing = vi.spyOn(Animated, 'timing');
    const { value, rest } = standing(0);

    settle(value, rest, { to: 1, ...glide, ms: 0 });

    expect(timing).not.toHaveBeenCalled();
    expect(JSON.stringify(value)).toBe('1');
    expect(rest.current).toBe(1);
  });

  it('rests there once it has arrived', () => {
    const { value, rest } = standing(0);
    const { end } = underWay();

    settle(value, rest, { to: 1, ...glide });
    const onItsWay = rest.current;
    end({ finished: true });

    expect(onItsWay).toBeNull();
    expect(rest.current).toBe(1);
  });

  it('sets out again when it was stopped on its way', () => {
    const { value, rest } = standing(0);
    const { timing, stop } = underWay();

    settle(value, rest, { to: 1, ...glide })?.();
    settle(value, rest, { to: 1, ...glide });

    expect(stop).toHaveBeenCalledTimes(1);
    expect(timing).toHaveBeenCalledTimes(2);
  });
});
