import { continueLabel, titleRuntime } from '@kromatv/core';
import { useFormat } from '@kromatv/ui';
import { Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { Pressable } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import { type DownloadEntry, useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { radius, type } from '#mobile/lib/theme';
import { DownloadFace } from './download-face.component';

/** A finished download: a press plays it, a swipe offers to delete it. */
export function SavedRow({ entry }: Readonly<{ entry: DownloadEntry }>) {
  const { remove } = useDownloads();
  const swipe = useRef<SwipeableMethods>(null);
  const drop = () => {
    swipe.current?.close();
    void remove(entry.item.id);
  };

  return (
    <ReanimatedSwipeable
      ref={swipe}
      overshootRight={false}
      friction={1.6}
      rightThreshold={36}
      renderRightActions={() => <DeleteAction onPress={drop} />}
    >
      <PlayedOnPress entry={entry} />
    </ReanimatedSwipeable>
  );
}

function PlayedOnPress({ entry }: Readonly<{ entry: DownloadEntry }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const fmt = useFormat();
  const router = useRouter();
  const { item, sizeBytes } = entry;
  const facts = [continueLabel(item).detail, titleRuntime(t, item), fmt.bytes(sizeBytes)];

  return (
    <Pressable
      onPress={() => router.push(`/player/${item.id}`)}
      style={({ pressed }) => [s.row, pressed && s.rowPressed]}
    >
      <DownloadFace
        item={item}
        art={entry.backdropUrl ?? entry.posterUrl}
        detail={facts.filter(Boolean).join(' · ')}
      />
    </Pressable>
  );
}

function DeleteAction({ onPress }: Readonly<{ onPress(): void }>) {
  const s = useStyles(sDefinition);
  const t = useT();

  return (
    <Pressable onPress={onPress} style={s.deleteAction}>
      <Icon name="trash" size={22} thickness={2} />
      <Text style={s.deleteLabel}>{t('common.delete')}</Text>
    </Pressable>
  );
}

const sDefinition = styles({
  row: { row: true, align: 'center', gap: 12, p: 8, bg: 'bg', radius: radius.md },
  rowPressed: { bg: 'surface1' },
  deleteAction: { center: true, gap: 4, w: 92, ms: 8, bg: 'danger', radius: radius.md },
  deleteLabel: { ...type.small, color: 'text', fontWeight: '700' },
});
