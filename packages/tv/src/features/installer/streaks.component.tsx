import { useEffect, useState } from 'react';
import { Animated, Easing, type ImageSourcePropType, StyleSheet } from 'react-native';
import { scaleAbout } from './scale-about';
import { LIGHT } from './types';

const FLIGHT_MS = 1500;
const LAYERS = [0, 1 / 3, 2 / 3];
const FLIGHT = { from: 0.7, to: 2.6 } as const;

/** Streaks of light that fly out of the lamp towards whoever looks, without end. */
export function Streaks({ source }: Readonly<{ source: ImageSourcePropType }>) {
  return LAYERS.map((delay) => (
    <StreakLayer key={delay} source={source} delay={delay * FLIGHT_MS} />
  ));
}

function StreakLayer({ source, delay }: Readonly<{ source: ImageSourcePropType; delay: number }>) {
  const [flight] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const once = Animated.timing(flight, {
      toValue: 1,
      duration: FLIGHT_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    const flights = Animated.sequence([Animated.delay(delay), Animated.loop(once)]);
    flights.start();
    return () => flights.stop();
  }, [flight, delay]);
  const opacity = flight.interpolate({
    inputRange: [0, 0.3, 0.75, 1],
    outputRange: [0, 1, 1, 0],
  });
  return (
    <Animated.Image
      source={source}
      style={[
        StyleSheet.absoluteFill,
        s.whole,
        { opacity, transform: scaleAbout(flight, LIGHT, FLIGHT) },
      ]}
    />
  );
}

const s = StyleSheet.create({ whole: { width: '100%', height: '100%' } });
