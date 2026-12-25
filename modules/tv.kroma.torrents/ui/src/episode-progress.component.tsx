import { ModuleId, type SlotProps, useAdminHost } from '@kromatv/module-sdk';
import { Box, Progress, Row, Text } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { percentOf } from './download-state';
import { DownloadsView } from './schemas';

const MODULE_ID = ModuleId.parse('tv.kroma.torrents');
const POLL_MS = 4000;

function useRequestDownloads(requestId: string) {
  const { client } = useAdminHost();
  const { data } = useQuery({
    queryKey: ['admin', 'requests', requestId, 'downloads'],
    queryFn: () => client.modules.api(MODULE_ID).get('/downloads', DownloadsView),
    refetchInterval: POLL_MS,
    retry: false,
  });
  return data?.downloads ?? [];
}

/** How far along the download of one episode is, on the core's request page.
 *  Every row of a request reads the same query. */
export function EpisodeProgress({
  requestId,
  season,
  episode,
}: Readonly<SlotProps['requests.episode.progress']>) {
  const downloads = useRequestDownloads(requestId);
  const row = downloads.find(
    (d) =>
      d.requestId === requestId &&
      d.season === season &&
      d.episodes?.includes(episode) &&
      d.status !== 'imported' &&
      d.status !== 'failed',
  );
  if (!row) {
    return null;
  }
  const progress = Math.min(1, Math.max(0, row.progress));
  return (
    <Row gap={8} align="center" mt={2}>
      <Box flex minW={0}>
        <Progress value={progress} />
      </Box>
      <Text variant="meta" color="info" shrink={0}>
        {percentOf(progress)}
      </Text>
    </Row>
  );
}
