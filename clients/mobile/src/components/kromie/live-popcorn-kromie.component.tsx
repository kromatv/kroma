import { Kromie } from '@kromatv/kromies';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useGreeting } from './greeting.hook';

export interface LivePopcornKromieProps {
  /** What stands in for it until it is there. */
  picture: ReactNode;
  paused: boolean;
}

/** The one that is drawn live: it looks at the finger, and is glad when it is tapped. */
export function LivePopcornKromie({ picture, paused }: Readonly<LivePopcornKromieProps>) {
  const { act, greet } = useGreeting();
  const lab: any = globalThis;
  lab.__greet = greet;
  return (
    <Pressable accessible={false} onPress={greet} style={StyleSheet.absoluteFill}>
      <Kromie.Root {...act} fallback={picture} paused={paused}>
        <Kromie.Popcorn />
      </Kromie.Root>
    </Pressable>
  );
}
