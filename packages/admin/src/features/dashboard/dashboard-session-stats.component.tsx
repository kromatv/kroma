import type { NetworkKind, PlaybackSession } from '@kromatv/client/admin';
import type { Translate } from '@kromatv/i18n';
import { TABULAR } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import { Box, type ColorValue, Progress, Row, Text } from '@kromatv/ui/kit';
import { StatField } from '#admin/features/dashboard/stat-field.component';

interface Tone {
  ink: ColorValue;
  bg: ColorValue;
}

const NETWORK_TONE: Record<NetworkKind, Tone> = {
  LAN: { ink: 'success', bg: 'success/12' },
  WAN: { ink: 'info', bg: 'info/12' },
};

function pipeTone(mode: string, t: Translate): { ink: ColorValue; bg: ColorValue; label: string } {
  if (mode === 'transcode') {
    return { ink: 'accent', bg: 'accentWash/14', label: t('admin.audioTranscode') };
  }
  if (mode === 'remux') {
    return { ink: 'info', bg: 'info/14', label: t('admin.remux') };
  }
  return { ink: 'success', bg: 'success/14', label: t('admin.directPlay') };
}

/** Where a session is in its title: the time, a bar with what the player has
 *  buffered, and the length. */
export function SessionProgress({ s }: Readonly<{ s: PlaybackSession }>) {
  const fmt = useFormat();
  const duration = s.durationMs ?? 0;
  const loaded = s.bufferedMs == null || duration === 0 ? undefined : s.bufferedMs / duration;
  return (
    <Row gap={12}>
      <Text variant="meta" color="textMuted" tabular>
        {fmt.timecode(s.positionMs)}
      </Text>
      <Box flex>
        <Progress
          label={s.title}
          value={duration ? s.positionMs / duration : 0}
          buffered={loaded}
          waiting={s.state === 'buffering'}
          rounded
        />
      </Box>
      <Text variant="meta" color="textDim" tabular>
        {duration ? fmt.timecode(duration) : '-'}
      </Text>
    </Row>
  );
}

/** What the client reported it is doing with a session. The server's own
 *  account, including a picture it had to re-encode, is the transcoding panel. */
export function SessionStats({ s }: Readonly<{ s: PlaybackSession }>) {
  const t = useT();
  const fmt = useFormat();
  const pipe = pipeTone(s.mode, t);
  const transcode = s.mode === 'transcode';
  const network = NETWORK_TONE[s.network];
  return (
    <Row wrap gapX={26} gapY={10}>
      <StatField label={t('admin.statPlayback')} ink={pipe.ink} bg={pipe.bg}>
        {pipe.label}
      </StatField>
      <StatField label={t('admin.statVideo')} ink="success">
        {s.videoLabel}
      </StatField>
      <StatField label={t('admin.statAudioTrack')} ink={transcode ? 'accent' : 'success'}>
        {transcode ? `${s.audioLabel} → AAC` : s.audioLabel}
      </StatField>
      <StatField label={t('admin.statSubtitles')}>{s.subtitle || t('subtitle.none')}</StatField>
      <StatField label={t('admin.statBitrate')} style={TABULAR}>
        {s.bitrate > 0 ? `${fmt.mbps(s.bitrate)} Mb/s` : '-'}
      </StatField>
      <StatField label={t('admin.statNetwork')} ink={network.ink} bg={network.bg}>
        {s.network} · {s.ip}
      </StatField>
    </Row>
  );
}
