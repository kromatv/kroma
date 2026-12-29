import { render } from '@testing-library/react';
import { Animated } from 'react-native';
import { expect, it, vi } from 'vitest';
import { FillView } from './fill-view.component';

it('fills on the native driver, in the time it is given', () => {
  const timing = vi.spyOn(Animated, 'timing');

  render(<FillView ms={8000} />);

  expect(timing).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ toValue: 1, duration: 8000, useNativeDriver: true }),
  );
});

it('is full from the start when it is given no time', () => {
  const timing = vi.spyOn(Animated, 'timing');

  render(<FillView ms={0} />);

  expect(timing).not.toHaveBeenCalled();
});
