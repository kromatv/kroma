import { useT } from '@kromatv/module-sdk';
import { Box, Button, Callout, Text } from '@kromatv/ui/kit';
import type { ComponentProps } from 'react';
import { TorrentContents } from './torrent-contents.component';
import type { TorrentReading } from './use-torrent-reading.hook';

type ContentsProps = ComponentProps<typeof TorrentContents>;

interface FilesPanelProps {
  reading: TorrentReading;
  onRetry: () => void;
  episodes: ContentsProps['episodes'];
  selection: ContentsProps['selection'];
}

/** Step three of a manual add: which of the torrent's files to download. */
export function FilesPanel({ reading, onRetry, episodes, selection }: Readonly<FilesPanelProps>) {
  const t = useT();
  const { analysis, analyzing, error } = reading;
  return (
    <Box gap={12}>
      {error ? (
        <Callout.Root size="sm" tone="danger" icon="alert-triangle">
          <Callout.Title>{error}</Callout.Title>
          <Callout.Actions>
            <Button variant="glass" size="sm" label={t('manual.analyze')} onPress={onRetry} />
          </Callout.Actions>
        </Callout.Root>
      ) : null}
      {analyzing ? (
        <Text variant="meta" color="text/45">
          {t('manual.analyzing')}
        </Text>
      ) : null}
      {analysis ? (
        <TorrentContents analysis={analysis} episodes={episodes} selection={selection} />
      ) : null}
    </Box>
  );
}
