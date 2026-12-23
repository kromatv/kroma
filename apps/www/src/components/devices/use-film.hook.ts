import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { TextureLoader } from 'three';
import { useShot } from '#site/components/things/use-player.hook';
import { TelevisionPicture } from '#site/lib/devices/television';
import { MENUS } from '#site/lib/menus';
import { inItsColors } from '#site/lib/scene/in-its-colors';

/** What a television shows: KROMA over the film. */
export function useFilm(film: HTMLVideoElement, on: number): TelevisionPicture {
  const shot = useShot(film);
  const menus = useLoader(TextureLoader, MENUS);
  const picture = useMemo(() => {
    menus.forEach(inItsColors);
    return new TelevisionPicture(shot);
  }, [shot, menus]);
  useEffect(() => () => picture.dispose(), [picture]);
  useFrame((_, seconds) => picture.show(menus[on], seconds), -2);
  return picture;
}
