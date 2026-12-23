import { useCallback, useEffect, useState } from 'react';
import { useBeams } from '#site/components/cinema/use-beams.hook';
import { sceneAt } from '#site/lib/reel';

function start(film: HTMLVideoElement | null) {
  film?.play().catch(() => undefined);
}

interface Watcher {
  onTime: (seconds: number) => void;
  onPlaying: (isPlaying: boolean) => void;
}

function watch(film: HTMLVideoElement, { onTime, onPlaying }: Watcher) {
  const off = new AbortController();
  let frame = 0;
  const tick = () => {
    onTime(film.currentTime);
    frame = requestAnimationFrame(tick);
  };
  const play = () => {
    onPlaying(true);
    cancelAnimationFrame(frame);
    tick();
  };
  const pause = () => {
    onPlaying(false);
    cancelAnimationFrame(frame);
  };
  film.addEventListener('playing', play, { signal: off.signal });
  film.addEventListener('pause', pause, { signal: off.signal });
  return () => {
    off.abort();
    cancelAnimationFrame(frame);
  };
}

function useFollowed(film: HTMLVideoElement | null) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [scene, setScene] = useState(() => sceneAt(0));
  useEffect(() => {
    if (!film) {
      return undefined;
    }
    const onTime = (seconds: number) => setScene(sceneAt(seconds));
    return watch(film, { onTime, onPlaying: setIsPlaying });
  }, [film]);
  return { isPlaying, scene };
}

/** The reel of the home page and the beams behind it. The film plays from when something shows it
 *  and calls `begin`, until that is gone, unless the reader stopped it. */
export function useReel() {
  const [film, setFilm] = useState<HTMLVideoElement | null>(null);
  const [isShown, setIsShown] = useState(false);
  const [isHeld, setIsHeld] = useState(false);
  const { isPlaying, scene } = useFollowed(film);
  const { beams, ...light } = useBeams();

  const begin = useCallback(() => {
    setIsShown(true);
    if (!isHeld) {
      start(film);
    }
    return () => film?.pause();
  }, [film, isHeld]);

  const toggle = () => {
    setIsHeld(isPlaying);
    if (isPlaying) {
      beams.current?.pause();
    } else {
      start(film);
      beams.current?.play();
    }
  };

  return { ...light, film, setFilm, begin, isShown, isHeld, isPlaying, scene, toggle };
}
