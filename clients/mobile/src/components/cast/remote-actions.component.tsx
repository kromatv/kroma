import type { CastNowPlaying, CastTrack } from '@kromatv/client/cast';
import { type IconName, ListRow } from '@kromatv/ui/kit';
import { SettingRow } from '#mobile/components/setting-row.component';
import { useT } from '#mobile/lib/i18n';

interface RemoteOrders {
  onAudio: () => void;
  onSubtitles: () => void;
  onNext: () => void;
  onContinueHere: () => void;
  onStop: () => void;
}

interface RemoteActionsProps extends RemoteOrders {
  playing: CastNowPlaying;
  deviceName: string;
}

interface Row {
  icon: IconName;
  label: string;
  value?: string;
  offered: boolean;
  onPress: () => void;
}

function useTrackRows({ playing, onAudio, onSubtitles }: RemoteActionsProps): Row[] {
  const t = useT();
  const { audioTracks, audioIndex, subtitles, subtitleIndex } = playing;
  return [
    {
      icon: 'wave-sine',
      label: t('player.audioTrack'),
      value: labelOf(audioTracks, audioIndex),
      offered: audioTracks.length > 1,
      onPress: onAudio,
    },
    {
      icon: 'badge-cc',
      label: t('player.subtitles'),
      value: labelOf(subtitles, subtitleIndex) ?? t('player.subtitlesOff'),
      offered: subtitles.length > 0,
      onPress: onSubtitles,
    },
  ];
}

function useOrderRows({ playing, deviceName, ...orders }: RemoteActionsProps): Row[] {
  const t = useT();
  return [
    {
      icon: 'player-track-next',
      label: t('player.nextEpisode'),
      offered: playing.item.kind === 'episode',
      onPress: orders.onNext,
    },
    {
      icon: 'device-mobile',
      label: t('cast.continueHere'),
      offered: true,
      onPress: orders.onContinueHere,
    },
    {
      icon: 'player-stop-filled',
      label: t('cast.stop'),
      value: t('cast.stopHint', { device: deviceName }),
      offered: true,
      onPress: orders.onStop,
    },
  ];
}

/** The tracks the television offers a choice of, then what this phone can ask
 *  of it. */
export function RemoteActions(props: Readonly<RemoteActionsProps>) {
  return (
    <>
      <RowCard rows={useTrackRows(props)} ends="sheet" />
      <RowCard rows={useOrderRows(props)} ends="action" />
    </>
  );
}

function RowCard({ rows, ends }: Readonly<{ rows: Row[]; ends: 'sheet' | 'action' }>) {
  const offered = rows.filter((row) => row.offered);
  if (offered.length === 0) {
    return null;
  }
  return (
    <ListRow.Group>
      {offered.map(({ icon, label, value, onPress }) => (
        <SettingRow
          key={icon}
          icon={icon}
          label={label}
          value={value}
          ends={ends}
          onPress={onPress}
        />
      ))}
    </ListRow.Group>
  );
}

function labelOf(tracks: CastTrack[], index?: number | null) {
  return tracks.find((track) => track.index === index)?.label;
}
