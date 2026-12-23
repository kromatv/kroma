import { hasUpNext } from '../player-chrome-state';
import { playerInputHandlers } from '../player-input';
import { useIdleCursor } from './use-idle-cursor.hook';
import type { PlayerFilm } from './use-player-film.hook';
import { usePlayerNav } from './use-player-nav.hook';
import { usePlayerNudges } from './use-player-nudges.hook';
import { useStageLayout } from './use-stage-layout.hook';

/** The control row that fits the stage, what each of its controls does, and what the
 *  pointer does over the picture. */
export function usePlayerControls({ c, flags, slots, onCast, close }: PlayerFilm) {
  const { onPlay } = slots.credits;
  const layout = useStageLayout({ flags, hasNext: Boolean(onPlay) });
  const nudges = usePlayerNudges(c);
  const nav = usePlayerNav({
    playing: c.playing,
    actions: {
      togglePlay: c.togglePlay,
      seekNudge: nudges.seek,
      onNext: () => onPlay?.(),
      sheetHasItems: hasUpNext(slots.upNext.data),
      toggleMute: c.toggleMute,
      togglePip: c.togglePip,
      toggleFullscreen: c.toggleFullscreen,
      onCast,
      onExit: close,
    },
    controls: layout.metrics.controls,
  });
  useIdleCursor({ hidden: flags.pointer && !nav.revealed });
  const locked = slots.panel != null;
  const input = playerInputHandlers({ nav, controller: c, flags, locked });
  return { layout, nudges, nav, locked, input };
}
