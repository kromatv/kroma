import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import {
  Animated,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type LayoutRectangle,
  StyleSheet,
  View,
} from 'react-native';
import { type Point, seenFrom } from '../move/gaze';
import { LOOK, LookContext } from '../skin/look.context';
import { Boundary } from './boundary';
import { FADE } from './canvas';
import { GlPicture } from './gl-picture.component';
import { PointerContext } from './pointer.context';
import type { TheatreProps } from './theatre.component';
import { useAppFrameloop } from './use-app-frameloop.hook';

/** Planting them all takes a phone most of a second, and a Kromie as wide as a phone has no
 *  pixels for more. */
const ON_A_PHONE = { ...LOOK, hairs: 45_000 };

const AHEAD: Point = [0, 0];

const GONE = { inputRange: [0, 1], outputRange: [1, 0] };

/** Fades the live one in, and takes it away at once: a view that is gone has nothing to fade. */
function useFadeIn(toValue: 0 | 1): Animated.Value {
  const [there] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const duration = toValue * FADE;
    Animated.timing(there, { toValue, duration, useNativeDriver: true }).start();
  }, [there, toValue]);
  return there;
}

function useBox() {
  const [box, setBox] = useState<LayoutRectangle | null>(null);
  const at = useRef(AHEAD);
  const follow = ({ nativeEvent }: GestureResponderEvent) => {
    if (box) {
      const { locationX, locationY } = nativeEvent;
      at.current = seenFrom({ ...box, left: 0, top: 0 }, [locationX, locationY]);
    }
  };
  const lift = () => {
    at.current = AHEAD;
  };
  return {
    box,
    at,
    heard: {
      onLayout: ({ nativeEvent }: LayoutChangeEvent) => setBox(nativeEvent.layout),
      onTouchStart: follow,
      onTouchMove: follow,
      onTouchEnd: lift,
      onTouchCancel: lift,
    },
  };
}

function InAnApp({ at, children }: Readonly<{ at: RefObject<Point>; children: ReactNode }>) {
  return (
    <LookContext value={ON_A_PHONE}>
      <PointerContext value={at}>{children}</PointerContext>
    </LookContext>
  );
}

interface FadingProps {
  opacity: Animated.Value | Animated.AnimatedInterpolation<number>;
  children: ReactNode;
}

function Fading({ opacity, children }: Readonly<FadingProps>) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none">
      {children}
    </Animated.View>
  );
}

function named(label: string | undefined) {
  return {
    accessible: Boolean(label),
    role: label ? ('img' as const) : undefined,
    'aria-label': label,
    'aria-hidden': !label,
  };
}

/** The view a stage is in, with the picture that waits for it. */
export function Theatre({ label, fallback, paused, shown, children }: Readonly<TheatreProps>) {
  const frameloop = useAppFrameloop({ paused });
  const [open, setOpen] = useState(false);
  const there = useFadeIn(open ? 1 : 0);
  const { box, at, heard } = useBox();

  return (
    <View {...heard} {...named(label)} style={s.box}>
      <Fading opacity={there.interpolate(GONE)}>{fallback}</Fading>
      <Fading opacity={there}>
        <Boundary fallback={null}>
          {box ? (
            <GlPicture
              key={`${box.width}x${box.height}`}
              frameloop={frameloop}
              set={shown === 1}
              onOpen={setOpen}
            >
              <InAnApp at={at}>{children}</InAnApp>
            </GlPicture>
          ) : null}
        </Boundary>
      </Fading>
    </View>
  );
}

const s = StyleSheet.create({ box: { width: '100%', height: '100%' } });
