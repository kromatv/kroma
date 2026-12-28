import { continueLabel } from '@kromatv/core';
import { Box, ListRow, Menu, type MenuHold } from '@kromatv/ui/kit';
import { Alert, type AlertButton } from 'react-native';
import { useDownloads } from '#mobile/lib/downloads';
import type { Arrival } from '#mobile/lib/downloads/pace/forecast';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { DownloadFace } from './download-face.component';
import { rowRoom } from './row-room';
import { useTitlePage } from './title-page.hook';
import { TransferRing } from './transfer-ring.component';
import { standingOf, type Telling, type Transfer } from './transfers';
import { useTurn } from './turn.hook';

function useChoices(transfer: Transfer) {
  const t = useT();
  const { cancel } = useDownloads();
  const turn = useTurn(transfer);
  const { item } = transfer;
  const drop = { label: t('offline.cancelDownload'), run: () => cancel(item.id) };
  const back: AlertButton = { text: t('common.back'), style: 'cancel' };
  const dropped: AlertButton = { text: drop.label, style: 'destructive', onPress: drop.run };
  const ask = () =>
    turn
      ? Alert.alert(continueLabel(item).title, undefined, [
          { text: turn.label, onPress: turn.run },
          dropped,
          back,
        ])
      : Alert.alert(drop.label, undefined, [back, dropped]);
  return { turn, drop, ask };
}

interface TransferRowProps {
  transfer: Transfer;
  arrival: Arrival;
  telling: Telling;
}

function wordsOf({ transfer, arrival, telling }: Readonly<TransferRowProps>) {
  const { item, mode, progress } = transfer;
  return {
    ...continueLabel(item),
    size: arrival.total === null ? null : telling.bytes(arrival.total),
    standing: standingOf(telling, { mode, progress, seconds: arrival.seconds }),
  };
}

function TransferFace(row: Readonly<TransferRowProps>) {
  const { artwork } = useClient().media;
  const { item } = row.transfer;
  const { title, detail, size, standing } = wordsOf(row);
  return (
    <DownloadFace
      id={item.id}
      art={artwork.backdropFor(item) ?? artwork.posterFor(item)}
      title={title}
      facts={[detail, size]}
      note={standing}
      noteTone="text"
    />
  );
}

function TransferLine({
  row,
  ...control
}: Readonly<MenuHold & { row: TransferRowProps; onPress: () => void }>) {
  const { title, detail, standing } = wordsOf(row);

  return (
    <Box>
      <ListRow.Root
        {...control}
        chevron={false}
        label={[title, detail, standing].filter(Boolean).join(', ')}
        style={rowRoom.ended}
      >
        <TransferFace {...row} />
      </ListRow.Root>
      <Box pointerEvents="box-none" style={rowRoom.end}>
        <TransferRing transfer={row.transfer} />
      </Box>
    </Box>
  );
}

/** A title on its way to the phone: when it is there, and a press or a long
 *  press for what can be done about it. */
export function TransferRow(row: Readonly<TransferRowProps>) {
  const { turn, drop, ask } = useChoices(row.transfer);
  const page = useTitlePage(row.transfer.item);
  return (
    <Menu.Root label={continueLabel(row.transfer.item).title}>
      <Menu.Region asChild>
        <TransferLine row={row} onPress={ask} />
      </Menu.Region>
      <Menu.Header>
        <TransferFace {...row} />
      </Menu.Header>
      {turn ? (
        <Menu.Item icon={turn.icon} onSelect={turn.run}>
          {turn.label}
        </Menu.Item>
      ) : null}
      <Menu.Item icon={page.icon} onSelect={page.run}>
        {page.label}
      </Menu.Item>
      <Menu.Separator />
      <Menu.Item icon="x" tone="danger" onSelect={drop.run}>
        {drop.label}
      </Menu.Item>
    </Menu.Root>
  );
}
