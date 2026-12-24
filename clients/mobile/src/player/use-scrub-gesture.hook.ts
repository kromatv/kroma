import { useState } from 'react';
import { useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import { timeAt } from './scrub-geometry';

const DRAG_STARTS_AFTER: [number, number] = [-5, 5];

export interface Scrubbing {
  onSeek: (abs: number) => void;
  onScrubStart?: () => void;
  onScrubEnd?: () => void;
}

/** A finger on a scrub bar: `preview` is the second under it while it drags,
 * and the film seeks when it lifts, or on a tap. */
export function useScrubGesture(
  bar: { width: number; dur: number },
  { onSeek, onScrubStart, onScrubEnd }: Scrubbing,
) {
  const [preview, setPreview] = useState<number | null>(null);
  const seekTo = (x: number) => {
    onSeek(timeAt(x, bar));
    setPreview(null);
  };
  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetX: DRAG_STARTS_AFTER,
    onBegin: ({ x }) => {
      onScrubStart?.();
      setPreview(timeAt(x, bar));
    },
    onUpdate: ({ x }) => setPreview(timeAt(x, bar)),
    onDeactivate: ({ x }) => seekTo(x),
    onFinalize: () => {
      setPreview(null);
      onScrubEnd?.();
    },
  });
  const tap = useTapGesture({
    runOnJS: true,
    onDeactivate: ({ x, canceled }) => (canceled ? setPreview(null) : seekTo(x)),
  });
  return { preview, gesture: useCompetingGestures(pan, tap) };
}
