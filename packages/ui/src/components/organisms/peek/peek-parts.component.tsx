import type { ReactNode } from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { styles } from '#ui/core';
import { ease } from '#ui/lib/motion/ease';
import { FlightView } from '#ui/lib/motion/flight-view.component';
import { GlideView } from '#ui/lib/motion/glide-view.component';
import { usePeek } from './peek-context';

export const PEEK_MS = 380;

const APPEAR_MS = 120;
const GROUND_MS = 260;
const STEP_MS = 60;
const RISE = 28;
const ZOOM = 1.06;

const s = styles({
  ground: { bg: 'bg', overflow: 'hidden', pointerEvents: 'none' },
});

interface PeekGroundProps {
  /** The picture, filling the ground, and what keeps words readable over it. */
  children?: ReactNode;
}

/** What hides the screen behind, a wide picture as a rule. */
function Ground({ children }: Readonly<PeekGroundProps>) {
  const { shown, still } = usePeek('Ground');
  return (
    <GlideView
      opacity={shown ? 1 : 0}
      ms={GROUND_MS}
      easing={ease.out}
      style={[StyleSheet.absoluteFill, s.ground]}
    >
      <GlideView
        scale={shown || still ? 1 : ZOOM}
        ms={PEEK_MS * 2}
        easing={ease.out}
        style={StyleSheet.absoluteFill}
      >
        {children}
      </GlideView>
    </GlideView>
  );
}

interface PeekPictureProps {
  /** Its width, in px: what its size on the control is told from. */
  width: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** The picture of the control, which leaves it for its own place here and goes back to it. */
function Picture({ width, style, children }: Readonly<PeekPictureProps>) {
  const { shown, source, still } = usePeek('Picture');
  return (
    <FlightView
      source={still ? null : source}
      landed={shown}
      width={width}
      ms={PEEK_MS}
      easing={ease.glide}
      style={style}
    >
      {children}
    </FlightView>
  );
}

interface PeekRiseProps extends Omit<BoxProps, 'children'> {
  /** Its turn: 0 comes first, 1 a moment later. */
  turn?: number;
  children: ReactNode;
}

/** Words and controls that come up one after the other beside the picture. */
function Rise({ turn = 0, children, ...box }: Readonly<PeekRiseProps>) {
  const { shown, still } = usePeek('Rise');
  return (
    <GlideView
      y={shown || still ? 0 : RISE}
      opacity={shown ? 1 : 0}
      ms={shown ? PEEK_MS : APPEAR_MS}
      delay={shown && !still ? (turn + 1) * STEP_MS : 0}
      easing={ease.out}
    >
      <Box {...box}>{children}</Box>
    </GlideView>
  );
}

export type { PeekGroundProps, PeekPictureProps, PeekRiseProps };
export { Ground, Picture, Rise };
