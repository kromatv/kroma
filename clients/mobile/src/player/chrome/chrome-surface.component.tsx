import {
  Box,
  radius as cornerRadius,
  styles,
  Text,
  fontSizes as textSizes,
  useStyles,
} from '@kromatv/ui/kit';
import * as Haptics from 'expo-haptics';
import { type ReactNode, useState } from 'react';
import { StyleSheet } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { type EdgeInsets, useSafeAreaInsets } from 'react-native-safe-area-context';
import { controlsLift, controlsTop } from '#mobile/player/controls-lift';
import type { Transport } from '#mobile/player/engine';
import { type ChromeReveal, useChromeReveal } from '#mobile/player/use-chrome-reveal.hook';
import { skipAt } from './picture-touch';
import { usePictureGestures } from './use-picture-gestures.hook';
import { usePictureSize } from './use-picture-size.hook';
import { usePictureZoom } from './use-picture-zoom.hook';

const NO_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

export interface ChromeFrame extends Pick<ChromeReveal, 'poke' | 'hold'> {
  visible: boolean;
  insets: EdgeInsets;
  lift: number;
  top: number;
  width: number;
  height: number;
  onBarLayout: (height: number) => void;
}

function PictureNote({ note, top }: Readonly<{ note: string; top: number }>) {
  const s = useStyles(definition);
  return (
    <Box style={[s.note, { top }]} pointerEvents="none">
      <Text style={s.noteText}>{note}</Text>
    </Box>
  );
}

/** Where the controls of a player stand on a phone. The picture of an upright
 * phone, `compact`, reaches no edge of the screen. */
function useControlsPlace({ visible, compact }: { visible: boolean; compact: boolean }) {
  const [barHeight, setBarHeight] = useState(0);
  const safeInsets = useSafeAreaInsets();
  const insets = compact ? NO_INSETS : safeInsets;
  return {
    visible,
    insets,
    onBarLayout: setBarHeight,
    lift: controlsLift({ visible, compact, barHeight, bottomInset: insets.bottom }),
    top: controlsTop({ visible, compact, topInset: insets.top }),
  };
}

/** The touch surface under a phone player's chrome: a tap shows or hides the
 * controls, a double tap on an outer third skips ten seconds, a pinch switches
 * fit and fill. `children` draws the chrome from where the controls stand:
 * `lift` clears them from below, `top` from above. */
export function ChromeSurface({
  engine,
  fill,
  onZoom,
  notice,
  compact,
  children,
}: Readonly<{
  engine: Pick<Transport, 'waiting' | 'skip'>;
  fill: boolean;
  onZoom(fill: boolean): void;
  notice?: string | null;
  compact: boolean;
  children(frame: ChromeFrame): ReactNode;
}>) {
  const { shown, poke, toggle, hold } = useChromeReveal();
  const place = useControlsPlace({ visible: shown || engine.waiting, compact });
  const { width, height, onLayout } = usePictureSize();
  const zoom = usePictureZoom({ fill, onZoom });
  const onDoubleTap = (x: number) => {
    const seconds = skipAt(x, width);
    if (seconds === 0) {
      return;
    }
    engine.skip(seconds);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    poke();
  };
  const gesture = usePictureGestures({ onTap: toggle, onDoubleTap, onPinch: zoom.pinch });
  const note = zoom.note ?? notice;
  return (
    <Box fill dir="ltr" onLayout={onLayout}>
      {/* Behind the controls: a press on one of them must not hide them all. */}
      <GestureDetector gesture={gesture}>
        <Box fill />
      </GestureDetector>
      <Box style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {note ? <PictureNote note={note} top={place.insets.top + 18} /> : null}
        {children({ ...place, width, height, poke, hold })}
      </Box>
    </Box>
  );
}

const definition = styles({
  note: {
    absolute: true,
    self: 'center',
    px: 14,
    py: 7,
    bg: 'bg/80',
    radius: cornerRadius.pill,
  },
  noteText: { color: 'text', fontSize: textSizes.caption, fontWeight: '600' },
});
