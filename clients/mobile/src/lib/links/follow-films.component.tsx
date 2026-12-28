import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useDownloads } from '#mobile/lib/downloads';
import { filmNamed, holdFilm, useHeldFilm } from './held-film';

/** Plays the download the person opened in Files, once the downloads are read. A
 *  title only another profile downloaded opens its page, where the server says
 *  whether this one may watch it. Draws nothing. */
export function FollowFilms(): null {
  const router = useRouter();
  const { entries, everyone, loaded } = useDownloads();
  const film = useHeldFilm();

  useEffect(() => {
    if (!film || !loaded) {
      return;
    }
    holdFilm(null);
    const id = everyone.find(({ fileUri }) => filmNamed(fileUri) === film)?.itemId;
    if (id) {
      const own = entries.some(({ itemId }) => itemId === id);
      router.navigate(own ? `/player/${id}` : `/item/${id}`);
    }
  }, [film, loaded, entries, everyone, router]);
  return null;
}
