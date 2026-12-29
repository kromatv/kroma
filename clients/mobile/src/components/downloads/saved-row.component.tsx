import { continueLabel, resumeSeconds, titleRuntime } from '@kromatv/core';
import { useFormat } from '@kromatv/ui';
import { Icon, ListRow, Menu, type MenuHold, styles, Text } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import { SwipeRow } from '#mobile/components/swipe-row.component';
import { itemPlayLabel } from '#mobile/components/title-page/play-label';
import { WatchedBar } from '#mobile/components/title-page/watched-bar.component';
import { type DownloadEntry, useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { useLeftAt } from '#mobile/lib/progress';
import { radius, type } from '#mobile/lib/theme';
import { DownloadFace, PlayMark } from './download-face.component';
import { rowRoom } from './row-room';
import { useTitlePage } from './title-page.hook';

interface SavedRowProps {
  entry: DownloadEntry;
  name: string;
}

/** A finished download: a press plays it, a swipe offers to delete it and a
 *  long press lists all that can be done with it. */
export function SavedRow({ entry, name }: Readonly<SavedRowProps>) {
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
      <SavedMenu entry={entry} name={name} onDelete={drop} />
    </SwipeRow>
  );
}

function SavedMenu({ entry, name, onDelete }: Readonly<SavedRowProps & { onDelete(): void }>) {
  const t = useT();
  const router = useRouter();
  const { item } = entry;
  const resumeSec = resumeSeconds(useLeftAt(item.id), item.durationMs);
  const page = useTitlePage(item);
  const play = () => router.push(`/player/${item.id}`);
  return (
    <Menu.Root label={name}>
      <Menu.Region asChild>
        <PlayedOnPress entry={entry} name={name} onPress={play} />
      </Menu.Region>
      <Menu.Header>
        <SavedFace entry={entry} name={name} />
      </Menu.Header>
      <Menu.Item icon="player-play-filled" onSelect={play}>
        {itemPlayLabel(t, { device: undefined, resumeSec })}
      </Menu.Item>
      <Menu.Item icon={page.icon} onSelect={page.run}>
        {page.label}
      </Menu.Item>
      <Menu.Separator />
      <Menu.Item icon="trash" tone="danger" onSelect={onDelete}>
        {t('offline.remove')}
      </Menu.Item>
    </Menu.Root>
  );
}

function useAbout({ item }: DownloadEntry) {
  const t = useT();
  return [continueLabel(item).detail, titleRuntime(t, item)];
}

interface SavedFaceProps extends SavedRowProps {
  note?: string | null;
  children?: ReactNode;
}

function SavedFace({ entry, name, note, children }: Readonly<SavedFaceProps>) {
  const fmt = useFormat();
  return (
    <DownloadFace
      id={entry.item.id}
      art={entry.backdropUrl ?? entry.posterUrl}
      title={name}
      facts={[...useAbout(entry), fmt.bytes(entry.sizeBytes)]}
      note={note}
    >
      {children}
    </DownloadFace>
  );
}

function PlayedOnPress({
  entry,
  name,
  ...control
}: Readonly<SavedRowProps & MenuHold & { onPress(): void }>) {
  const t = useT();
  const { item } = entry;
  const leftAt = useLeftAt(item.id);
  const own = useDownloads().ahead.taken.includes(item.id);

  return (
    <ListRow.Root
      {...control}
      chevron={false}
      label={[name, ...useAbout(entry)].filter(Boolean).join(', ')}
      style={rowRoom.whole}
    >
      <SavedFace entry={entry} name={name} note={own ? t('offline.aheadTaken') : null}>
        <PlayMark />
        <WatchedBar item={item} progress={leftAt} />
      </SavedFace>
    </ListRow.Root>
  );
}

function DeleteAction({ onPress }: Readonly<{ onPress(): void }>) {
  const t = useT();

  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={s.deleteAction}>
      <Icon name="trash" size={22} thickness={2} />
      <Text style={s.deleteLabel}>{t('common.delete')}</Text>
    </Pressable>
  );
}

const s = styles({
  deleteAction: { center: true, gap: 4, w: 92, ms: 8, bg: 'danger', radius: radius.md },
  deleteLabel: { ...type.small, color: 'text', fontWeight: '700' },
});
