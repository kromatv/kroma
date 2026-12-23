import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { type Group, TextureLoader } from 'three';
import { Screen } from '#site/components/devices/screen.component';
import { Slab } from '#site/components/devices/slab.component';
import { ScreenPicture } from '#site/lib/devices/screen-picture';
import { picture } from '#site/lib/pictures';
import { POSTER } from '#site/lib/profiles/plan';
import { inItsColors } from '#site/lib/scene/in-its-colors';
import { TIME } from '#site/lib/scene/time';

export interface PosterProps {
  /** The film, by the name of its picture. */
  of: string;
  /** Radians. Posters with another one move at another moment. */
  phase: number;
}

/** A film behind glass, which hangs in the air. */
export function Poster({ of, phase }: Readonly<PosterProps>) {
  const hung = useRef<Group>(null);
  const image = useLoader(TextureLoader, picture(`poster-${of}`));
  const screen = useMemo(() => {
    const drawn = new ScreenPicture(POSTER);
    inItsColors(image);
    drawn.show(image, 1);
    return drawn;
  }, [image]);
  useEffect(() => () => screen.dispose(), [screen]);
  useFrame(() => {
    hung.current?.position.setY(0.012 * Math.sin(0.9 * TIME.value + phase));
    hung.current?.rotation.set(0, 0.05 * Math.sin(0.6 * TIME.value + phase), 0);
  });
  return (
    <group ref={hung}>
      <Slab outline={POSTER} border={0.008} thick={0.018} />
      <Screen outline={POSTER} picture={screen} />
    </group>
  );
}
