import { type CSSProperties, type RefObject, useEffect, useEffectEvent, useRef } from 'react';
import { ease } from '#ui/lib/motion/ease';
import type { ClipFilmProps } from './clip-film.types';
import { useVoiceFade } from './voice-fade.hook';

const COVER: CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  pointerEvents: 'none',
};

const FILM: CSSProperties = { ...COVER, objectFit: 'cover' };

const isSoundRefused = (error: unknown) =>
  error instanceof DOMException && error.name === 'NotAllowedError';

function play(video: HTMLVideoElement, onFailed: (error: unknown) => void): void {
  const started: Promise<void> | undefined = video.play();
  started?.catch(onFailed);
}

function playSilencedIfNeeded(video: HTMLVideoElement, onSilenced: () => void): void {
  play(video, (error) => {
    if (video.muted || !isSoundRefused(error)) {
      return;
    }
    video.muted = true;
    onSilenced();
    play(video, () => undefined);
  });
}

const HLS = 'application/vnd.apple.mpegurl';

function letGo(video: HTMLVideoElement): void {
  video.pause();
  video.removeAttribute('src');
  video.load();
}

function setLevel(video: HTMLVideoElement | null, level: number): void {
  if (video) {
    video.volume = level;
  }
}

function useFile(props: Readonly<ClipFilmProps>): RefObject<HTMLVideoElement | null> {
  const { src, streamed, sound } = props;
  const held = useRef<HTMLVideoElement>(null);
  const over = useEffectEvent(props.onOver);

  useEffect(() => {
    if (held.current) {
      held.current.muted = !sound;
    }
  }, [sound]);

  useEffect(() => {
    const video = held.current;
    if (!video) {
      return undefined;
    }
    if (streamed && !video.canPlayType(HLS)) {
      over();
      return undefined;
    }
    video.src = src;
    return () => letGo(video);
  }, [src, streamed]);

  return held;
}

function usePlayed(props: Readonly<ClipFilmProps>): RefObject<HTMLVideoElement | null> {
  const held = useFile(props);
  const { playing } = props;
  const silenced = useEffectEvent(props.onSilenced);

  useEffect(() => {
    const video = held.current;
    if (!video || !playing) {
      return undefined;
    }
    playSilencedIfNeeded(video, () => silenced());
    return () => video.pause();
  }, [held, playing]);

  useVoiceFade((level) => setLevel(held.current, level), props);

  return held;
}

/** A film that covers its parent, on the page's own `<video>`. The file is let go
 * of with the component, so the page stops downloading it. */
export function ClipFilm(props: Readonly<ClipFilmProps>) {
  const { shown, fadeMs, onPicture, onOver, children } = props;
  const fade = `opacity ${fadeMs}ms ${ease.out.css}`;
  return (
    <div style={{ ...COVER, opacity: Number(shown), transition: fade }}>
      <video
        ref={usePlayed(props)}
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        preload="auto"
        tabIndex={-1}
        aria-hidden
        onPlaying={onPicture}
        onEnded={onOver}
        onError={onOver}
        style={FILM}
      >
        <track kind="captions" />
      </video>
      {children}
    </div>
  );
}
