import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import type { Color } from 'three';
import type { Outline } from '#site/lib/devices/outline';
import { REACH, ScreenGlow as Glow } from '#site/lib/devices/screen-glow';

export interface ScreenGlowProps {
  outline: Outline;
  /** The mean colour of its picture. Asked at every frame. */
  light: () => Color;
  /** Defaults to 1. */
  strength?: number;
}

/** The light around a small screen. */
export function ScreenGlow({ outline, light, strength = 1 }: Readonly<ScreenGlowProps>) {
  const glow = useMemo(() => new Glow(outline), [outline]);
  useEffect(() => () => glow.dispose(), [glow]);
  useFrame(() => glow.shine(light(), strength));
  const beyond = REACH * outline.tall;
  return (
    <mesh material={glow} position-z={0.006} renderOrder={3}>
      <planeGeometry args={[outline.wide + beyond, outline.tall + beyond]} />
    </mesh>
  );
}
