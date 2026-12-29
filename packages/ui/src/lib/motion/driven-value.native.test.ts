import { Animated } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { drivenValue } from './driven-value';

describe('a value a finger moves', () => {
  it('is the device its own from the start', () => {
    const made = vi.spyOn(Animated, 'Value');

    const value = drivenValue(2);

    expect(made).toHaveBeenCalledExactlyOnceWith(2, { useNativeDriver: true });
    expect(JSON.stringify(value)).toBe('2');
  });
});
