import { useStableCallback } from '@kromatv/ui/kit';
import {
  useCompetingGestures,
  useExclusiveGestures,
  usePinchGesture,
  useTapGesture,
} from 'react-native-gesture-handler';

interface PictureTouch {
  onTap: () => void;
  onDoubleTap: (x: number) => void;
  onPinch: (scale: number) => void;
}

/** What fingers do on a phone player's picture. A double tap is never a tap. */
export function usePictureGestures({ onTap, onDoubleTap, onPinch }: PictureTouch) {
  const tapped = useStableCallback(onTap);
  const tappedTwice = useStableCallback(onDoubleTap);
  const pinched = useStableCallback(onPinch);
  const tap = useTapGesture({ runOnJS: true, onDeactivate: () => tapped() });
  const doubleTap = useTapGesture({
    runOnJS: true,
    numberOfTaps: 2,
    onDeactivate: ({ x, canceled }) => {
      if (!canceled) {
        tappedTwice(x);
      }
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onDeactivate: ({ scale }) => pinched(scale),
  });
  return useCompetingGestures(pinch, useExclusiveGestures(doubleTap, tap));
}
