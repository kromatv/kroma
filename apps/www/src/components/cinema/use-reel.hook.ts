import { type RefObject, useEffect, useRef, useState } from 'react';
import { useBeams } from '#site/components/cinema/use-beams.hook';
import { sceneAt } from '#site/lib/reel';
import { wantsMotion } from '#site/lib/wants-motion';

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

function useFollowed(video: RefObject<HTMLVideoElement | null>) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [scene, setScene] = useState(() => sceneAt(0));
  useEffect(() => {
    const film = video.current;
    if (!film) {
      return undefined;
    }
    const onTime = (seconds: number) => setScene(sceneAt(seconds));
    const onPlaying = (isOn: boolean) => {
      setIsPlaying(isOn);
      setHasStarted(true);
    };
    const off = watch(film, { onTime, onPlaying });
    if (wantsMotion()) {
      start(film);
    }
    return off;
  }, [video]);
  return { isPlaying, hasStarted, scene };
}

/** Plays the home page's reel and the beams behind it, unless the reader asked
 *  for less motion, and says which film is on. */
export function useReel() {
  const video = useRef<HTMLVideoElement>(null);
  const followed = useFollowed(video);
  const { beams, ...light } = useBeams();

  const toggle = () => {
    if (video.current?.paused) {
      start(video.current);
      beams.current?.play();
    } else {
      video.current?.pause();
      beams.current?.pause();
    }
  };

  return { video, ...light, ...followed, toggle };
}
