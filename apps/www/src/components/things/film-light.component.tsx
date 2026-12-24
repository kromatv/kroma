import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Color, PointLight } from 'three';
import { vivid } from '#site/lib/devices/vivid';

export interface FilmLightProps {
  /** The mean colour of the film. Asked at every frame. */
  light: () => Color;
  /** How many metres before the screen it is. From a metre before a television it reaches the side
   *  of a thing that the reader sees, and it is there by default. */
  before?: number;
  /** Defaults to 46, for a television. */
  strength?: number;
}

/** The light of a film on those who watch it. */
export function FilmLight({ light, before = 0.95, strength = 46 }: Readonly<FilmLightProps>) {
  const lamp = useRef<PointLight>(null);
  useFrame(() => {
    if (lamp.current) {
      vivid(light(), lamp.current.color);
    }
  });
  return (
    <pointLight
      ref={lamp}
      position={[0, 0, before]}
      intensity={strength}
      distance={5}
      decay={1.6}
    />
  );
}
