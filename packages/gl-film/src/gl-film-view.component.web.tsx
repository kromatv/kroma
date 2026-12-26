import { useEffect, useEffectEvent, useRef } from 'react';
import { openPlayer, type Player } from './player';
import type { GlFilmViewProps } from './view-props';

const WHOLE = {
  position: 'absolute',
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  overflow: 'hidden',
} as const;

function playFrom(player: Player | null, begun: number | null): void {
  if (begun !== null) {
    player?.play(performance.now() - (Date.now() - begun));
  }
}

function usePlayer({ film, begun, mayEnd, onReady, onEnd, onFail }: GlFilmViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<Player>(null);
  const isReady = useEffectEvent(() => onReady?.());
  const isOver = useEffectEvent(() => onEnd?.());
  const isLost = useEffectEvent(() => onFail?.());
  const follow = useEffectEvent((opened: Player) => {
    playFrom(opened, begun);
    if (mayEnd) {
      opened.letEnd();
    }
  });

  useEffect(() => {
    if (!host.current) {
      return undefined;
    }
    const opened = openPlayer(host.current, film, { isReady, isOver, isLost });
    player.current = opened;
    follow(opened);
    return opened.close;
  }, [film]);

  useEffect(() => playFrom(player.current, begun), [begun]);

  useEffect(() => {
    if (mayEnd) {
      player.current?.letEnd();
    }
  }, [mayEnd]);

  return host;
}

/** Plays a film over the whole of what it is in. */
export function GlFilmView(props: Readonly<GlFilmViewProps>) {
  const host = usePlayer(props);
  return <div ref={host} style={WHOLE} />;
}
