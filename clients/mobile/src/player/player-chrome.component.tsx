import { PictureSubtitles, StatsPanel, type SubtitleAppearance } from '@kromatv/ui';
import type { ComponentProps } from 'react';
import { AirPlayBackdrop } from './chrome/airplay-backdrop.component';
import { type ChromeFrame, ChromeSurface } from './chrome/chrome-surface.component';
import {
  ControlsLayer,
  type ControlsLayerProps,
  type FilmShortcuts,
} from './chrome/controls-layer.component';
import { FilmPrompts } from './chrome/film-prompts.component';
import { CueLine } from './chrome/overlays.component';
import { PortraitControls } from './chrome/portrait-controls.component';
import { RoomFaces, RoomOverlay } from './room/room-chrome.component';
import { usePhoneStats } from './use-phone-stats.hook';
import type { Subtitles } from './use-subtitles.hook';

type Panel = ComponentProps<typeof StatsPanel>;

function FilmStats({
  frame: { insets, top, width, height },
  ...panel
}: Readonly<Pick<Panel, 'controller' | 'onClose'> & { frame: ChromeFrame }>) {
  return (
    <StatsPanel
      {...panel}
      top={top}
      start={insets.left + 16}
      width={Math.min(460, width - insets.left - insets.right - 32)}
      maxHeight={height - top - Math.max(insets.bottom, 12)}
    />
  );
}

type FilmControlsProps = Readonly<
  Omit<ControlsLayerProps, 'insets' | 'poke' | 'hold' | 'onBarLayout'> & {
    frame: ChromeFrame;
    compact: boolean;
    folded?: boolean;
  }
>;

function FilmControls({ frame, compact, folded, ...film }: FilmControlsProps) {
  const { visible, insets, poke, hold, onBarLayout } = frame;
  if (!visible) {
    return null;
  }
  return compact ? (
    <PortraitControls engine={film.engine} poke={poke} folded={folded} />
  ) : (
    <ControlsLayer {...film} {...{ insets, poke, hold, onBarLayout }} />
  );
}

function DiscLine({
  pictures,
  engine: { cur, playing, waiting },
  frame,
}: Readonly<Pick<Subtitles, 'pictures'> & Pick<FilmControlsProps, 'engine' | 'frame'>>) {
  return pictures ? (
    <PictureSubtitles
      {...pictures}
      key={pictures.url}
      positionSec={cur}
      playing={playing && !waiting}
      clearance={frame.visible ? frame.lift : 0}
    />
  ) : null;
}

type PlayerChromeProps = Readonly<
  Omit<FilmControlsProps, 'frame' | 'compact' | 'shortcuts' | 'casting'> &
    FilmShortcuts &
    Omit<ComponentProps<typeof ChromeSurface>, 'engine' | 'compact' | 'children'> & {
      cue: string;
      pictures: Subtitles['pictures'];
      appearance: SubtitleAppearance;
      statsOn: boolean;
      onToggleStats: () => void;
      resumedAt?: number;
      compact?: boolean;
      external?: boolean;
    }
>;

/** Everything a phone draws over a film. */
export function PlayerChrome({
  cue,
  pictures,
  appearance,
  statsOn,
  onToggleStats,
  fill,
  onZoom,
  notice,
  resumedAt,
  compact = false,
  external,
  next,
  onPlayNext,
  onPip,
  onCast,
  onFullscreen,
  ...film
}: PlayerChromeProps) {
  const { engine, item } = film;
  const getStats = usePhoneStats(engine, item);
  return (
    <ChromeSurface {...{ engine, fill, onZoom, notice, compact }}>
      {(frame) => (
        <>
          <AirPlayBackdrop item={item} shown={external} />
          <CueLine cue={cue} bottom={frame.lift} appearance={appearance} />
          <DiscLine pictures={pictures} engine={engine} frame={frame} />
          <RoomOverlay top={frame.top} controls={frame.visible} />
          <RoomFaces insets={frame.insets} top={frame.top} bottom={frame.lift} />
          {statsOn ? (
            <FilmStats controller={{ getStats }} onClose={onToggleStats} frame={frame} />
          ) : null}
          <FilmPrompts {...{ engine, item, frame, next, onPlayNext, resumedAt }} />
          <FilmControls
            {...film}
            {...{ frame, compact }}
            casting={external}
            shortcuts={{ next, onPlayNext, onPip, onCast, onFullscreen }}
          />
        </>
      )}
    </ChromeSurface>
  );
}
