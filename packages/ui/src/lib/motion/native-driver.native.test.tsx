import { render } from '@testing-library/react';
import { Animated } from 'react-native';
import { expect, it } from 'vitest';
import { usePanelTravel } from '#ui/lib/player/panel-travel.hook';
import { useRise } from '#ui/lib/player/rise.hook';
import { useFlipMotion } from './flip-motion.hook';

const useFlipped = () => useFlipMotion(true, 20, 0).slide;
const useUnflipped = () => useFlipMotion(false, 20, 0).slide;
const useShown = () => usePanelTravel(true, 300);
const useGone = () => usePanelTravel(false, 300);
const useRisen = () => useRise().copy;

it.each([
  ['the thumb of a control that is on', useFlipped, 'translateX(20px)'],
  ['the thumb of a control that is off', useUnflipped, 'translateX(0px)'],
  ['a panel on screen', useShown, 'translateX(0px)'],
  ['a panel off screen', useGone, 'translateX(300px)'],
  ['a page faded up', useRisen, 'translateY(0px)'],
])('brings %s to rest in its place', (_name, useFace, at) => {
  const Face = () => <Animated.View testID="face" style={useFace()} />;

  const { getByTestId } = render(<Face />);

  expect(getByTestId('face').style.transform).toBe(at);
});
