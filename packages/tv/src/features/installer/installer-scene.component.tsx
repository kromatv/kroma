import { Box } from '@kromatv/ui/kit';
import { useReducedMotion } from '@kromatv/ui/reduced-motion';
import { type ReactNode, useEffect, useState } from 'react';
import { Animated, Easing, type ImageSourcePropType, StyleSheet } from 'react-native';
import { useKromieMoves } from './kromie-moves.hook';
import { scaleAbout } from './scale-about';
import { Streaks } from './streaks.component';
import { FEET, type InstallerPictures, type Mood } from './types';

const MOODS: readonly Mood[] = ['hello', 'busy', 'ready'];
const ROOM_FADE_MS = 500;
const FACE_FADE_MS = 160;
const BREATH = { from: 1, to: 1.014 } as const;

/** A Kromie in KROMA's light, who shows how the installation goes. */
export function InstallerScene({
  mood,
  pictures,
}: Readonly<{ mood: Mood; pictures: InstallerPictures }>) {
  const isStill = useReducedMotion();
  const { lift, breath } = useKromieMoves(mood, isStill ? 'still' : 'lively');
  const moves = [{ translateY: lift }, ...scaleAbout(breath, FEET, BREATH)];
  return (
    <Box fill pointerEvents="none">
      {MOODS.map((one) => (
        <Shown key={one} on={one === mood} ms={ROOM_FADE_MS}>
          <Picture source={pictures.rooms[one]} />
        </Shown>
      ))}
      <Shown on={mood === 'busy'} ms={ROOM_FADE_MS}>
        {isStill ? null : <Streaks source={pictures.streaks} />}
      </Shown>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: moves }]}>
        {MOODS.map((one) => (
          <Shown key={one} on={one === mood} ms={FACE_FADE_MS}>
            <Picture source={pictures.kromies[one]} />
          </Shown>
        ))}
      </Animated.View>
    </Box>
  );
}

function Shown({ on, ms, children }: Readonly<{ on: boolean; ms: number; children: ReactNode }>) {
  const [opacity] = useState(() => new Animated.Value(on ? 1 : 0));
  useEffect(() => {
    const fade = Animated.timing(opacity, {
      toValue: on ? 1 : 0,
      duration: ms,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    fade.start();
    return () => fade.stop();
  }, [on, ms, opacity]);
  return <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>{children}</Animated.View>;
}

function Picture({ source }: Readonly<{ source: ImageSourcePropType }>) {
  return <Animated.Image source={source} style={[StyleSheet.absoluteFill, s.whole]} />;
}

const s = StyleSheet.create({ whole: { width: '100%', height: '100%' } });
