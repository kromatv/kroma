import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';
import { ClipFilm } from '#ui/lib/clip/clip-film.component';
import { useClipStage } from '#ui/lib/clip/clip-stage.hook';
import { useClipTurn } from '#ui/lib/clip/clip-turn.hook';
import { speak } from '#ui/lib/clip/clip-voice';
import { useForeground } from '#ui/lib/device/use-foreground.hook';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';

export interface PreviewClipProps {
  /** A short film. Without one the still comes back, in a fade when a clip covered it. */
  src: string | null;
  /** How long the still is looked at before the clip starts, in ms. Defaults to 1000. */
  delay?: number;
  /** Holds the clip on the picture it is at, and keeps one that waits from starting. */
  paused?: boolean;
  /** Plays it with its sound. Without by default. */
  sound?: boolean;
  /** Told when the browser refuses the sound: the clip goes on without. */
  onSilenced?: () => void;
  /** Told `true` once the clip covers the still, and `false` when the still is back. */
  onShow?: (shown: boolean) => void;
  /** Laid on the clip and fades with it: the veil the still has, where the clip covers that too. */
  children?: ReactNode;
}

type ClipProps = Omit<PreviewClipProps, 'src'> & { src: string; leaving: boolean };

const LOOKED_AT_MS = 1000;
const FADE_MS = 700;

function useToldOfShow({
  shown,
  onShow,
}: Readonly<{ shown: boolean }> & Pick<ClipProps, 'onShow'>) {
  const tell = useEffectEvent((now: boolean) => onShow?.(now));
  useEffect(() => {
    if (!shown) {
      return undefined;
    }
    tell(true);
    return () => tell(false);
  }, [shown]);
}

function useHeard({
  sound = false,
  leaving,
  ended,
}: Pick<ClipProps, 'sound' | 'leaving'> & { ended: boolean }): boolean {
  const heard = sound && !leaving && !ended;
  useEffect(() => (heard ? speak() : undefined), [heard]);
  return sound;
}

function Clip(props: Readonly<ClipProps>) {
  const { delay = LOOKED_AT_MS, paused = false, leaving } = props;
  const { shown, drawn, ended, show, finish } = useClipStage({
    delay,
    paused,
    leaving,
    fadeMs: FADE_MS,
  });
  const mine = useClipTurn({ wanted: drawn && !ended });
  const inFront = useForeground();
  const sound = useHeard({ ...props, ended });
  useToldOfShow({ shown, onShow: props.onShow });
  if (!drawn) {
    return null;
  }
  return (
    <ClipFilm
      src={props.src}
      playing={mine && inFront && !paused}
      shown={shown}
      fadeMs={FADE_MS}
      sound={sound}
      onSilenced={() => props.onSilenced?.()}
      onPicture={show}
      onOver={finish}
    >
      {props.children}
    </ClipFilm>
  );
}

/** A few seconds of a film, played once over the still picture it is laid on.
 *  One plays at a time on the device: the latest takes the place of the one
 *  before. It leaves the still alone when it cannot be read or the reader asked
 *  for less movement. */
export function PreviewClip({ src, ...rest }: Readonly<PreviewClipProps>) {
  const reduced = useReducedMotion();
  const [last, setLast] = useState(src);
  if (src && src !== last) {
    setLast(src);
  }
  return reduced || !last ? null : <Clip key={last} {...rest} src={last} leaving={!src} />;
}
