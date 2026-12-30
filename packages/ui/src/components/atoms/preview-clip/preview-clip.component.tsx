import { type ReactNode, useContext, useEffect, useEffectEvent, useState } from 'react';
import { ClipFilm } from '#ui/lib/clip/clip-film.component';
import { useClipStage } from '#ui/lib/clip/clip-stage.hook';
import { useClipTurn } from '#ui/lib/clip/clip-turn.hook';
import { speak } from '#ui/lib/clip/clip-voice';
import { useForeground } from '#ui/lib/device/use-foreground.hook';
import { InSight } from '#ui/lib/layout/in-sight.component';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';
import { ScreenMotionContext } from '#ui/lib/scroll/page-turns';

export interface PreviewClipProps {
  /** A short film. Without one the still comes back, in a fade when a clip covered it. */
  src: string | null;
  /** An HLS playlist played in its place where `src` cannot be read. */
  live?: string | null;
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
  /** Told once a clip that was seen has played to its end, as it starts to fade out. */
  onEnd?: () => void;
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

function usePlayed(props: Readonly<ClipProps>) {
  const { delay = LOOKED_AT_MS, leaving } = props;
  const [inSight, setInSight] = useState(true);
  const still = useContext(ScreenMotionContext) === 'still';
  const paused = props.paused || !inSight || !still;
  const { finish, ...stage } = useClipStage({ delay, paused, leaving, fadeMs: FADE_MS });
  const { shown, drawn, ended } = stage;
  const mine = useClipTurn({ wanted: drawn && !ended && !paused });
  const inFront = useForeground();
  const end = () => {
    finish();
    if (shown) {
      props.onEnd?.();
    }
  };
  return { ...stage, playing: mine && inFront && !paused, end, setInSight };
}

function useFilm({
  src,
  live,
  shown,
  end,
}: Pick<ClipProps, 'src' | 'live'> & { shown: boolean; end: () => void }) {
  const [unread, setUnread] = useState(false);
  const streamed = unread && Boolean(live);
  const onOver = () => {
    if (shown || unread || !live) {
      end();
      return;
    }
    setUnread(true);
  };
  return { src: streamed && live ? live : src, streamed, onOver };
}

function Clip(props: Readonly<ClipProps>) {
  const { shown, drawn, ended, playing, show, end, setInSight } = usePlayed(props);
  const sound = useHeard({ ...props, ended });
  const film = useFilm({ ...props, shown, end });
  useToldOfShow({ shown, onShow: props.onShow });
  const drawnFilm = drawn ? (
    <ClipFilm
      key={film.src}
      {...film}
      playing={playing}
      shown={shown}
      fadeMs={FADE_MS}
      sound={sound}
      onSilenced={() => props.onSilenced?.()}
      onPicture={show}
    >
      {props.children}
    </ClipFilm>
  ) : null;
  return drawnFilm || !ended ? (
    <>
      <InSight onChange={setInSight} />
      {drawnFilm}
    </>
  ) : null;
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
