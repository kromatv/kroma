import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { useSlides } from '#site/components/scene/use-picture.hook';
import { useShot } from '#site/components/things/use-player.hook';
import { TelevisionPicture } from '#site/lib/devices/television';
import { MENUS } from '#site/lib/menus';

/** What a television shows: KROMA over the film. */
export function useFilm(film: HTMLVideoElement, on: number): TelevisionPicture {
  const menu = useSlides(MENUS, on);
  const shot = useShot(film);
  const picture = useMemo(() => new TelevisionPicture(shot), [shot]);
  useEffect(() => () => picture.dispose(), [picture]);
  useFrame((_, seconds) => picture.show(menu(), seconds), -2);
  return picture;
}
