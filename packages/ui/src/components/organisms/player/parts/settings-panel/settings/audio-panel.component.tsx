import { channelLabel } from '@kromatv/core';
import { Text } from '#ui/components/atoms/text';
import type { PlayerAudioTrack } from '#ui/components/organisms/player/media-types';
import { useStyles } from '#ui/core';
import { useT } from '#ui/services/i18n';
import { audioTrackName } from './audio-track-name';
import { panel } from './panel-style';
import { type Picking, PickList } from './pick-list.component';

interface AudioPanelProps extends Picking<number> {
  tracks: readonly PlayerAudioTrack[];
}

function formatOf(track: PlayerAudioTrack): string {
  const codec = track.codec.toUpperCase();
  const channels = channelLabel(track.channels);
  return channels ? `${codec} · ${channels}` : codec;
}

/** Audio-track picker (§5). */
export function AudioPanel({ tracks, ...picking }: Readonly<AudioPanelProps>) {
  const s = useStyles(panel);
  const t = useT();

  if (tracks.length === 0) {
    return <Text style={s.panelEmpty}>{t('player.noAudioTracks')}</Text>;
  }

  const options = tracks.map((track) => ({
    value: track.index,
    label: audioTrackName(t, track),
    sub: formatOf(track),
  }));

  return <PickList options={options} {...picking} />;
}
