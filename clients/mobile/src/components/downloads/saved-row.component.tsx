import { continueLabel, titleRuntime } from '@kromatv/core';
import { useFormat } from '@kromatv/ui';
import { Icon, ListRow, Menu, type MenuHold, styles, Text } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';
import { SwipeRow } from '#mobile/components/swipe-row.component';
import { WatchedBar } from '#mobile/components/title-page/watched-bar.component';
import { type DownloadEntry, useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { useLeftAt } from '#mobile/lib/progress';
import { radius, type } from '#mobile/lib/theme';
import { DownloadFace, PlayMark } from './download-face.component';
import { rowRoom } from './row-room';

interface SavedRowProps {
  entry: DownloadEntry;
  name: string;
}

/** A finished download: a press plays it, a swipe or a long press offers to
 *  delete it. */
export function SavedRow({ entry, name }: Readonly<SavedRowProps>) {
  const t = useT();
  const { remove } = useDownloads();
  const drop = () => void remove(entry.item.id);

  return (
    <SwipeRow
      renderActions={(close) => (
        <DeleteAction
          onPress={() => {
            close();
            drop();
          }}
        />
      )}
    >
      <Menu.Root label={name}>
        <Menu.Region asChild>
          <PlayedOnPress entry={entry} name={name} />
        </Menu.Region>
        <Menu.Item icon="trash" tone="danger" onSelect={drop}>
          {t('offline.remove')}
        </Menu.Item>
      </Menu.Root>
    </SwipeRow>
  );
}

function PlayedOnPress({ entry, name, ...hold }: Readonly<SavedRowProps & MenuHold>) {
  const t = useT();
  const fmt = useFormat();
  const router = useRouter();
  const { item, sizeBytes } = entry;
  const leftAt = useLeftAt(item.id);
  const own = useDownloads().ahead.taken.includes(item.id);
  const { detail } = continueLabel(item);
  const about = [detail, titleRuntime(t, item)];

  return (
    <ListRow.Root
      chevron={false}
      label={[name, ...about].filter(Boolean).join(', ')}
      style={rowRoom.whole}
      onPress={() => router.push(`/player/${item.id}`)}
      {...hold}
    >
      <DownloadFace
        id={item.id}
        art={entry.backdropUrl ?? entry.posterUrl}
        title={name}
        facts={[...about, fmt.bytes(sizeBytes)]}
        note={own ? t('offline.aheadTaken') : null}
      >
        <PlayMark />
        <WatchedBar item={item} progress={leftAt} />
      </DownloadFace>
    </ListRow.Root>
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
  deleteAction: { center: true, gap: 4, w: 92, ms: 8, bg: 'danger', radius: radius.md },
  deleteLabel: { ...type.small, color: 'text', fontWeight: '700' },
});
