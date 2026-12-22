import { type RefObject, useEffect, useRef, useState } from 'react';
import { useBeams } from '#site/components/cinema/use-beams.hook';
import { played, SCENES, sceneAt } from '#site/lib/reel';

const PAST_THE_CUT = 0.05;

const wantsMotion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

function fill(bar: HTMLElement | null, seconds: number) {
  bar?.querySelectorAll<HTMLElement>('.film-played').forEach((part, at) => {
    const scene = SCENES[at];
    if (scene) {
      part.style.scale = `${played(scene, seconds)} 1`;
    }
  });
}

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
  const bar = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [scene, setScene] = useState(() => sceneAt(0));
  useEffect(() => {
    const film = video.current;
    if (!film) {
      return undefined;
    }
    const onTime = (seconds: number) => {
      fill(bar.current, seconds);
      setScene(sceneAt(seconds));
    };
    const off = watch(film, { onTime, onPlaying: setIsPlaying });
    if (wantsMotion()) {
      start(film);
    }
    return off;
  }, [video]);
  return { bar, isPlaying, scene };
}

/** Plays the home page's reel and the beams behind it, unless the reader asked
 *  for less motion, and keeps the timeline in step. */
export function useReel() {
  const video = useRef<HTMLVideoElement>(null);
  const followed = useFollowed(video);
  const { beams, ...light } = useBeams();

  const play = () => {
    start(video.current);
    beams.current?.play();
  };
  const pause = () => {
    video.current?.pause();
    beams.current?.pause();
  };
  const seek = (seconds: number) => {
    if (video.current) {
      video.current.currentTime = seconds + PAST_THE_CUT;
      play();
    }
  };
  const toggle = () => (video.current?.paused ? play() : pause());

  return { video, ...light, ...followed, toggle, seek };
}
