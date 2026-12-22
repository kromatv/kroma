import type { Edition, ItemId, MediaItem } from '@kromatv/client/media';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Row, Spinner, Text } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { FileCard } from '#web/shared/ui/media/media-info-card.component';
import { filesByEdition, filesOf } from '#web/shared/ui/media/files-by-edition';

/** Every file behind the title `id`, under the cut it holds where the title
 *  has several. */
export function TitleFiles({ id }: Readonly<{ id: ItemId }>) {
  const { queries } = useWebRuntime();
  const t = useT();
  const { data: item, isPending } = useQuery(queries.catalogQueries.item(id));
  if (isPending) {
    return (
      <Box align="center" py={64}>
        <Spinner size={26} color="white/40" />
      </Box>
    );
  }
  if (!item) {
    return (
      <Text variant="meta" color="white/40" textAlign="center" py={64}>
        {t('mediaInfo.noFile')}
      </Text>
    );
  }
  return <FileCards item={item} />;
}

function FileCards({ item }: Readonly<{ item: MediaItem }>) {
  const files = filesOf(item);
  const groups = filesByEdition(item.editions, files);
  if (groups.length < 2) {
    return files.map((file, index) => (
      <FileCard key={file.id} file={file} number={files.length > 1 ? index + 1 : undefined} />
    ));
  }
  return groups.map((group) => (
    <Box key={group.edition.id} gap={10} mb={20}>
      <EditionHeading edition={group.edition} />
      {group.files.map(({ file, index }) => (
        <FileCard key={file.id} file={file} number={index + 1} />
      ))}
    </Box>
  ));
}

function EditionHeading({ edition: { name, durationMs } }: Readonly<{ edition: Edition }>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <Row align="baseline" gap={8}>
      <Text variant="overline" color="accent">
        {name ?? t('mediaInfo.editionUnnamed')}
      </Text>
      {typeof durationMs === 'number' ? (
        <Text variant="meta" color="white/35">
          {fmt.duration(durationMs)}
        </Text>
      ) : null}
    </Row>
  );
}
