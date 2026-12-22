import { continueLabel } from '@kromatv/core';
import { Box, Icon, styles, useStyles } from '@kromatv/ui/kit';
import { Alert, type AlertButton, Pressable } from 'react-native';
import { ProgressRing } from '#mobile/components/progress-ring.component';
import { useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { radius } from '#mobile/lib/theme';
import { DownloadFace } from './download-face.component';
import { type Transfer, transferLabel } from './transfers';

function useMenu({ item, mode }: Transfer): () => void {
  const t = useT();
  const { cancel, pause, resume } = useDownloads();
  const back: AlertButton = { text: t('common.back'), style: 'cancel' };
  const drop: AlertButton = {
    text: t('offline.cancelDownload'),
    style: 'destructive',
    onPress: () => cancel(item.id),
  };
  if (mode === 'queued') {
    return () => Alert.alert(t('offline.cancelDownload'), undefined, [back, drop]);
  }
  const turn: AlertButton =
    mode === 'paused'
      ? { text: t('offline.resume'), onPress: () => resume(item.id) }
      : { text: t('offline.pause'), onPress: () => pause(item.id) };
  return () => Alert.alert(continueLabel(item).title, undefined, [turn, drop, back]);
}

export function TransferRow({ transfer }: Readonly<{ transfer: Transfer }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { artwork } = useClient().media;
  const openMenu = useMenu(transfer);
  const { item, progress } = transfer;
  const paused = transfer.mode === 'paused';

  return (
    <Pressable onPress={openMenu} style={s.row}>
      <DownloadFace
        item={item}
        art={artwork.backdropFor(item) ?? artwork.posterFor(item)}
        detail={transferLabel(t, transfer)}
      />
      <Box style={s.ring}>
        <ProgressRing progress={paused ? Math.max(0, progress) : progress} size={36} />
        {paused ? (
          <Box pointerEvents="none" style={s.pausedGlyph}>
            <Icon name="player-pause-filled" size={12} color="textMuted" />
          </Box>
        ) : null}
      </Box>
    </Pressable>
  );
}

const sDefinition = styles({
  row: { row: true, align: 'center', gap: 12, p: 8, bg: 'bg', radius: radius.md },
  ring: { me: 4 },
  pausedGlyph: { absolute: true, top: 0, end: 0, bottom: 0, start: 0, center: true },
});
