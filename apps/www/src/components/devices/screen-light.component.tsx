import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import type { Color } from 'three';
import type { Outline } from '#site/lib/devices/outline';
import { ScreenLight as Lamp } from '#site/lib/devices/screen-light';

export interface ScreenLightProps {
  outline: Outline;
  /** Asked at every frame. */
  light: () => Color;
  /** Defaults to 1, for a screen as bright as the room it is in. */
  strength?: number;
}

/** The light of a screen, in the colours of what it shows. */
export function ScreenLight({ outline, light, strength = 1 }: Readonly<ScreenLightProps>) {
  const lamp = useMemo(() => new Lamp(outline), [outline]);
  useFrame(() => lamp.shine(light(), strength));
  return <primitive object={lamp} position-z={0.004} />;
}
