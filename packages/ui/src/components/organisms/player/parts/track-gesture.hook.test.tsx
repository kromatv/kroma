// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { View } from 'react-native';
import { expect, it, vi } from 'vitest';
import { useDragTrack } from '../hooks/use-drag-track.hook';
import { useTrackGesture } from './track-gesture.hook';

const always = () => true;
const idle = () => {};

function Track({ onGrab }: Readonly<{ onGrab: () => void }>) {
  const handlers = useTrackGesture(useDragTrack(), { onGrab, onMove: idle });
  return (
    <View {...handlers}>
      <View testID="chapter" onStartShouldSetResponder={always} />
    </View>
  );
}

it('takes over a drag that began on something else drawn on the track', () => {
  const onGrab = vi.fn();
  render(<Track onGrab={onGrab} />);
  const chapter = screen.getByTestId('chapter');
  fireEvent.mouseDown(chapter, { buttons: 1, clientX: 10 });
  expect(onGrab).not.toHaveBeenCalled();

  fireEvent.mouseMove(chapter, { buttons: 1, clientX: 40 });

  expect(onGrab).toHaveBeenCalledTimes(1);
});
