import { Kromie, type KromieName } from '@kromatv/kromies';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { type Act, useGreeting } from './greeting.hook';
import type { KromieScene } from './scenes';

interface Scene {
  who: KromieName;
  alone: Act;
  /** What it wears and holds. */
  things?: ReactNode;
  /** What is around it until somebody comes. */
  dreams?: ReactNode;
}

const SCENES: Record<KromieScene, Scene> = {
  popcorn: {
    who: 'coco',
    alone: { mood: 'joy', move: 'munch' },
    things: <Kromie.Popcorn />,
  },
  holiday: {
    who: 'azu',
    alone: { mood: 'laugh', move: 'bask' },
    things: (
      <>
        <Kromie.Shades />
        <Kromie.Coconut />
      </>
    ),
  },
  asleep: {
    who: 'vio',
    alone: { mood: 'sleepy', move: 'doze' },
    dreams: <Kromie.Snooze />,
  },
};

export interface LiveKromieProps {
  scene: KromieScene;
  /** What stands in for it until it is there. */
  picture: ReactNode;
  paused: boolean;
}

/** The one that is drawn live: it looks at the finger, and is glad when it is tapped. */
export function LiveKromie({ scene, picture, paused }: Readonly<LiveKromieProps>) {
  const { who, alone, things, dreams } = SCENES[scene];
  const { act, greet } = useGreeting(alone);
  const lab: any = globalThis;
  lab.__greet = greet;
  return (
    <Pressable accessible={false} onPress={greet} style={StyleSheet.absoluteFill}>
      <Kromie.Root {...act} who={who} fallback={picture} paused={paused}>
        {things}
        {act === alone ? dreams : null}
      </Kromie.Root>
    </Pressable>
  );
}
