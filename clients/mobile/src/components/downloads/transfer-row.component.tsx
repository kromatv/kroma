import { continueLabel } from '@kromatv/core';
import { Box, ListRow } from '@kromatv/ui/kit';
import { Alert, type AlertButton } from 'react-native';
import { useDownloads } from '#mobile/lib/downloads';
import type { Arrival } from '#mobile/lib/downloads/pace/forecast';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { DownloadFace } from './download-face.component';
import { rowRoom } from './row-room';
import { TransferRing } from './transfer-ring.component';
import { standingOf, type Telling, type Transfer } from './transfers';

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

interface TransferRowProps {
  transfer: Transfer;
  arrival: Arrival;
  telling: Telling;
}

/** A title on its way to the phone: when it is there, and a press for what can
 *  be done about it. */
export function TransferRow({ transfer, arrival, telling }: Readonly<TransferRowProps>) {
  const { artwork } = useClient().media;
  const openMenu = useMenu(transfer);
  const { item, mode, progress } = transfer;
  const { title, detail } = continueLabel(item);
  const size = arrival.total === null ? null : telling.bytes(arrival.total);
  const standing = standingOf(telling, { mode, progress, seconds: arrival.seconds });

  return (
    <Box>
      <ListRow.Root
        chevron={false}
        label={[title, detail, standing].filter(Boolean).join(', ')}
        style={rowRoom.ended}
        onPress={openMenu}
      >
        <DownloadFace
          id={item.id}
          art={artwork.backdropFor(item) ?? artwork.posterFor(item)}
          title={title}
          facts={[detail, size]}
          note={standing}
          noteTone="text"
        />
      </ListRow.Root>
      <Box pointerEvents="box-none" style={rowRoom.end}>
        <TransferRing transfer={transfer} />
      </Box>
    </Box>
  );
}
