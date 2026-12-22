import { Box, Row } from '@kromatv/ui/kit/atoms/box';
import { Text } from '@kromatv/ui/kit/atoms/text';
import {
  SyncBadge,
  SyncNow,
  SyncProgress,
  SyncStopped,
} from '#site/components/sync-status.component';
import { ago } from '#site/lib/ago';
import type { SyncDrive } from '#site/lib/use-sync-now.hook';
import type { SyncState } from '#site/lib/views';

/**
 * Where a project's sync stands, under its header: the badge, when it last
 * finished, how far a read has come, why it stopped, and, for a contributor
 * while nothing reads, "Sync now".
 */
export function SyncStrip({
  sync,
  syncedAt,
  drive,
}: Readonly<{ sync: SyncState; syncedAt: number | null; drive: SyncDrive | null }>) {
  return (
    <Box gap={10} p={14} radius="xl" bg="surface1" border="border">
      <Row gap={10} wrap align="center" between>
        <Row gap={10} align="center" wrap>
          <SyncBadge sync={sync} />
          <Text variant="meta" color="textDim">
            {syncedAt === null ? 'Not read yet' : `Last synced ${ago(syncedAt)}`}
          </Text>
        </Row>
        {drive ? <SyncNow sync={sync} run={drive.run} /> : null}
      </Row>
      <SyncProgress sync={sync} />
      <SyncStopped sync={sync} error={drive?.error ?? null} />
    </Box>
  );
}
