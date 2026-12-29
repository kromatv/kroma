import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { lightFilm } from '#ui/lib/brand/light/film';
import { useWholeFilm } from './whole-film.hook';

/** The film for this opening of the app, on this screen: all of it, or its end. */
export function useFilm({ asked }: { asked?: boolean }) {
  const { width, height } = useWindowDimensions();
  const { isWhole, keep } = useWholeFilm({ asked });
  const film = useMemo(() => lightFilm(width, height, { isWhole }), [width, height, isWhole]);
  return { film, isWhole, onWhole: keep };
}
