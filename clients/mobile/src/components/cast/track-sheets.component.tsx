import type { CastCommand, CastNowPlaying } from '@kromatv/client/cast';
import { useCast } from '@kromatv/ui';
import type { RefObject } from 'react';
import type { SheetHandle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { TrackPickerSheet } from './track-picker-sheet.component';

type Sheet = RefObject<SheetHandle | null>;

type Tracks = Pick<CastNowPlaying, 'audioTracks' | 'audioIndex' | 'subtitles' | 'subtitleIndex'>;

const NO_TRACKS: Tracks = { audioTracks: [], subtitles: [] };

interface TrackSheetsProps {
  playing?: Tracks;
  audio: Sheet;
  subtitles: Sheet;
}

/** The two pickers of the remote, listing the tracks the television itself
 *  reports. */
export function TrackSheets({ playing = NO_TRACKS, audio, subtitles }: Readonly<TrackSheetsProps>) {
  const t = useT();
  const { send } = useCast();
  const order = (sheet: Sheet, command: CastCommand) => {
    sheet.current?.dismiss();
    void send(command);
  };

  return (
    <>
      <TrackPickerSheet
        ref={audio}
        title={t('player.audioTrack')}
        tracks={playing.audioTracks}
        activeIndex={playing.audioIndex}
        onPick={(index) => index !== null && order(audio, { type: 'setAudio', index })}
      />
      <TrackPickerSheet
        ref={subtitles}
        title={t('player.subtitles')}
        tracks={playing.subtitles}
        activeIndex={playing.subtitleIndex}
        offLabel={t('player.subtitlesOff')}
        onPick={(index) => order(subtitles, { type: 'setSubtitle', index })}
      />
    </>
  );
}
