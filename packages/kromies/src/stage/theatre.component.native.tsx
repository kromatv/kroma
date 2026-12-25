import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Animated,
  type GestureResponderEvent,
  type LayoutRectangle,
  StyleSheet,
  View,
} from 'react-native';
import { type Point, seenFrom } from '../move/gaze';
import { LOOK, LookContext } from '../skin/look.context';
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

function useFade(toValue: number): Animated.Value {
  const [there] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(there, { toValue, duration: FADE, useNativeDriver: true }).start();
  }, [there, toValue]);
  return there;
}

function useFinger(box: LayoutRectangle | null) {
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
    at,
    touches: {
      onTouchStart: follow,
      onTouchMove: follow,
      onTouchEnd: lift,
      onTouchCancel: lift,
    },
  };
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

/** The view a stage is in, with the picture that waits for it. */
export function Theatre({ label, fallback, paused, shown, children }: Readonly<TheatreProps>) {
  const [box, setBox] = useState<LayoutRectangle | null>(null);
  const frameloop = useAppFrameloop({ paused });
  const there = useFade(shown);
  const { at, touches } = useFinger(box);

  return (
    <View
      {...touches}
      style={s.box}
      onLayout={({ nativeEvent }) => setBox(nativeEvent.layout)}
      accessible={Boolean(label)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={!label}
    >
      <Fading opacity={there.interpolate(GONE)}>{fallback}</Fading>
      <Fading opacity={there}>
        {box ? (
          <GlPicture key={`${box.width}x${box.height}`} frameloop={frameloop}>
            <LookContext value={ON_A_PHONE}>
              <PointerContext value={at}>{children}</PointerContext>
            </LookContext>
          </GlPicture>
        ) : null}
      </Fading>
    </View>
  );
}

const s = StyleSheet.create({ box: { width: '100%', height: '100%' } });
