import { titleRuntime } from '@kromatv/core';
import { useFormat } from '@kromatv/ui';
import { Icon, styles, Text } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';
import { SwipeRow } from '#mobile/components/swipe-row.component';
import { type DownloadEntry, useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { useLeftAt } from '#mobile/lib/progress';
import { radius, type } from '#mobile/lib/theme';
import { DownloadFace } from './download-face.component';

/** A finished download: a press plays it, a swipe offers to delete it. */
export function SavedRow({ entry }: Readonly<{ entry: DownloadEntry }>) {
  const { remove } = useDownloads();
  const drop = (close: () => void) => () => {
    close();
    void remove(entry.item.id);
  };

  return (
    <SwipeRow renderActions={(close) => <DeleteAction onPress={drop(close)} />}>
      <PlayedOnPress entry={entry} />
    </SwipeRow>
  );
}

function PlayedOnPress({ entry }: Readonly<{ entry: DownloadEntry }>) {
  const t = useT();
  const fmt = useFormat();
  const router = useRouter();
  const { item, sizeBytes } = entry;
  const leftAt = useLeftAt(item.id);
  const own = useDownloads().ahead.taken.includes(item.id);
  const facts = [titleRuntime(t, item), fmt.bytes(sizeBytes), own ? t('offline.aheadTaken') : null];

  return (
    <Pressable
      onPress={() => router.push(`/player/${item.id}`)}
      style={({ pressed }) => [s.row, pressed && s.rowPressed]}
    >
      <DownloadFace
        item={item}
        art={entry.backdropUrl ?? entry.posterUrl}
        facts={facts}
        leftAt={leftAt}
      />
    </Pressable>
  );
}

function DeleteAction({ onPress }: Readonly<{ onPress(): void }>) {
  const t = useT();

  return (
    <Pressable onPress={onPress} style={s.deleteAction}>
      <Icon name="trash" size={22} thickness={2} />
      <Text style={s.deleteLabel}>{t('common.delete')}</Text>
    </Pressable>
  );
}

const s = styles({
  row: { row: true, align: 'center', gap: 12, p: 8, bg: 'bg', radius: radius.md },
  rowPressed: { bg: 'surface1' },
  deleteAction: { center: true, gap: 4, w: 92, ms: 8, bg: 'danger', radius: radius.md },
  deleteLabel: { ...type.small, color: 'text', fontWeight: '700' },
});
