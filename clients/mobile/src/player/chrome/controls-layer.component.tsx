import type { MediaItem } from '@kromatv/client/media';
import { audioTracksOf } from '@kromatv/core';
import { useT } from '#mobile/lib/i18n';
import type { Engine } from '#mobile/player/engine';
import { PICTURE_BUTTON } from '#mobile/player/player-buttons';
import { OutsideRoom, RoomActions } from '#mobile/player/room/room-chrome.component';
import { episodeLine, headline } from '#mobile/player/title-lines';
import type { SheetView } from '#mobile/player/track-sheet.component';
import { usePlayerChapters } from '#mobile/player/use-player-chapters.hook';
import { ControlsFrame, type ControlsFrameProps } from './controls-frame.component';
import { RowShortcut } from './row-shortcut.component';

export interface FilmShortcuts {
  next?: MediaItem | null;
  onPlayNext?: () => void;
  onPip?: () => void;
  onCast?: () => void;
  onFullscreen?: () => void;
}

export interface PlayedFilm {
  engine: Omit<Engine, 'player'>;
  item: MediaItem;
}

function TrackShortcuts({
  engine,
  item,
  open,
}: Readonly<PlayedFilm & { open: (view: SheetView) => void }>) {
  const t = useT();
  const { length: dubs } = engine.offline ? engine.localAudio : audioTracksOf(item);
  return (
    <>
      {dubs > 1 ? (
        <RowShortcut
          icon="wave-sine"
          label={t('player.audioTracks')}
          onPress={() => open('audio')}
        />
      ) : null}
      <RowShortcut
        icon="badge-cc"
        label={t('player.subtitles')}
        onPress={() => open('subtitles')}
      />
      <OutsideRoom>
        <RowShortcut icon="gauge" label={t('player.speed')} onPress={() => open('speed')} />
      </OutsideRoom>
    </>
  );
}

function PictureShortcuts({
  onCast,
  onPip,
  casting,
  poke,
}: Readonly<Pick<FilmShortcuts, 'onCast' | 'onPip'> & { casting?: boolean; poke: () => void }>) {
  const t = useT();
  const pressed = (act: () => void) => () => {
    act();
    poke();
  };
  return (
    <>
      {onCast ? (
        <RowShortcut
          icon="cast"
          label={t('cast.moveToTv')}
          active={casting}
          onPress={pressed(onCast)}
        />
      ) : null}
      {onPip ? (
        <RowShortcut icon="picture-in-picture" label={t('player.pip')} onPress={pressed(onPip)} />
      ) : null}
    </>
  );
}

function PlayerShortcuts({
  next,
  onPlayNext,
  onFullscreen,
  onSettings,
  ...picture
}: Readonly<FilmShortcuts & { casting?: boolean; poke: () => void; onSettings: () => void }>) {
  const t = useT();
  return (
    <>
      {next && onPlayNext ? (
        <RowShortcut
          icon="player-track-next"
          label={t('player.nextEpisode')}
          onPress={onPlayNext}
        />
      ) : null}
      <PictureShortcuts {...picture} />
      <RowShortcut icon="settings" label={t('player.settings')} onPress={onSettings} />
      {onFullscreen ? (
        <RowShortcut icon="minimize" label={t('player.exitFullscreen')} onPress={onFullscreen} />
      ) : null}
    </>
  );
}

export type ControlsLayerProps = Readonly<
  Pick<
    ControlsFrameProps,
    'insets' | 'poke' | 'hold' | 'onBack' | 'tileFor' | 'onBarLayout' | 'scene'
  > &
    PlayedFilm & {
      shortcuts: FilmShortcuts;
      casting?: boolean;
      onOpenSheet: (view?: SheetView) => void;
    }
>;

/** The full-screen controls of a film or an episode. */
export function ControlsLayer({
  item,
  shortcuts,
  casting,
  onOpenSheet,
  ...frame
}: ControlsLayerProps) {
  const { engine, poke, hold } = frame;
  const chapters = usePlayerChapters(item, { durSec: engine.dur, online: !engine.offline });
  const open = (view?: SheetView) => {
    onOpenSheet(view);
    poke();
  };
  return (
    <ControlsFrame
      {...frame}
      title={headline(item)}
      subtitle={episodeLine(item)}
      chapters={chapters}
      actions={<RoomActions hold={hold} look={PICTURE_BUTTON} />}
      start={<TrackShortcuts engine={engine} item={item} open={open} />}
      end={
        <PlayerShortcuts {...shortcuts} casting={casting} poke={poke} onSettings={() => open()} />
      }
    />
  );
}
