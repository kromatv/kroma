import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
// "Media details" modal (admin): the technical truth about the file(s) backing
// one catalog item path, container, size, duration, and every video / audio /
// subtitle stream ffprobe found. All of this already rides on the item DTO the
// fiche loaded, so the modal reads from cache and adds no request.

import {
  type Edition,
  ItemId,
  type MediaFile,
  MediaFileId,
  type MediaItem,
} from '@kromatv/client/media';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Dialog, IconButton, Row, Spinner, Text } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { createCallable } from 'react-call';

import { FileCard } from '#web/shared/ui/media/media-info-card.component';

// Open with `await MediaInfoModal.call({ id, title })`; read-only, so it resolves
// (`void`) purely on dismiss. Its root is mounted once by `CatalogModalHosts`.
export const MediaInfoModal = createCallable<{ id: string; title: string }>(
  ({ call, id, title }) => {
    const webRuntime = useWebRuntime();

    const t = useT();
    // Cached: the fiche already loaded this item, so this resolves instantly.
    const { data: item, isPending } = useQuery(
      webRuntime.queries.catalogQueries.item(ItemId.parse(id)),
    );
    const files = item ? filesOf(item) : [];

    return (
      <Dialog.Root open title={title} width="lg" onClose={() => call.end()}>
        <Dialog.Header>
          <Row between align="flex-start" gap={16}>
            <Box shrink={1} minW={0}>
              <Text variant="overline" color="white/40">
                {t('mediaInfo.title')}
              </Text>
              <Text variant="title" mt={4} lines={1}>
                {title}
              </Text>
            </Box>
            <IconButton
              control="sm"
              icon="x"
              label={t('common.close')}
              onPress={() => call.end()}
            />
          </Row>
        </Dialog.Header>

        <Dialog.Panel>
          {isPending ? (
            <Box align="center" py={64}>
              <Spinner size={26} color="white/40" />
            </Box>
          ) : null}
          {!isPending && files.length === 0 ? (
            <Text variant="meta" color="white/40" textAlign="center" py={64}>
              {t('mediaInfo.noFile')}
            </Text>
          ) : null}
          <FileCards item={item} files={files} />
        </Dialog.Panel>
      </Dialog.Root>
    );
  },
);

// One cut's cards under its own heading. A title with a single cut has nothing to
// separate, so the headings only appear once there are two.
function FileCards({ item, files }: Readonly<{ item?: MediaItem; files: MediaFile[] }>) {
  const groups = item ? editionGroups(item, files) : [];
  if (groups.length < 2) {
    return files.map((file, index) => (
      <FileCard key={file.id} file={file} index={index} multi={files.length > 1} />
    ));
  }
  return groups.map(({ edition, files: cards }) => (
    <Box key={edition.id} gap={10} mb={20}>
      <EditionHeading edition={edition} />
      {cards.map(({ file, index }) => (
        <FileCard key={file.id} file={file} index={index} multi />
      ))}
    </Box>
  ));
}

function EditionHeading({ edition }: Readonly<{ edition: Edition }>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <Row align="baseline" gap={8}>
      <Text variant="overline" color="accent">
        {edition.name ?? t('mediaInfo.editionUnnamed')}
      </Text>
      {edition.durationMs != null ? (
        <Text variant="meta" color="white/35">
          {fmt.duration(edition.durationMs)}
        </Text>
      ) : null}
    </Row>
  );
}

function editionGroups(item: MediaItem, files: MediaFile[]) {
  const numbered = files.map((file, index) => ({ file, index }));
  return (item.editions ?? [])
    .map((edition) => ({
      edition,
      files: numbered.filter(({ file }) => file.editionId === edition.id),
    }))
    .filter(({ files: cards }) => cards.length > 0);
}

// A synthetic single-file result from the top-level fields, for legacy rows
// that predate the per-file list.
function filesOf(item: MediaItem): MediaFile[] {
  if (item.files.length) {
    return item.files;
  }
  return [
    {
      id: MediaFileId.parse(item.id),
      relPath: item.relPath ?? null,
      container: item.container,
      durationMs: item.durationMs ?? null,
      video: item.video ?? null,
      audio: item.audio ?? null,
      audioTracks: item.audioTracks ?? [],
      subtitles: item.subtitles ?? [],
      size: null,
      edition: null,
      probed: item.video != null,
      unreadable: null,
      editionId: null,
    },
  ];
}
