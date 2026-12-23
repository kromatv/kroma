import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { HALF } from '#site/components/television/television.component';
import { FilmColors } from '#site/lib/wall/film-colors';
import { filmWall } from '#site/lib/wall/film-wall';

const BEHIND = -0.14;

/** The wall behind the television, in the light of the film that is on. */
export function FilmWall({ film }: Readonly<{ film: HTMLVideoElement }>) {
  const colors = useMemo(() => new FilmColors(film), [film]);
  const material = useMemo(() => filmWall(colors.texture, HALF), [colors]);
  useEffect(
    () => () => {
      colors.texture.dispose();
      material.dispose();
    },
    [colors, material],
  );
  useFrame((_, seconds) => colors.step(seconds));
  return (
    <mesh material={material} position-z={BEHIND}>
      <planeGeometry args={[9, 7]} />
    </mesh>
  );
}
