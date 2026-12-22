import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Text } from '@kromatv/ui/kit/atoms/text';
import type { ReactNode } from 'react';
import { SyncError } from '#site/components/sync-error.component';
import {
  SyncBadge,
  SyncNow,
  SyncProgress,
  SyncStopped,
} from '#site/components/sync-status.component';
import { ago } from '#site/lib/ago';
import { drivenSync } from '#site/lib/sync-facts';
import { useSyncNow } from '#site/lib/use-sync-now.hook';
import type { RepositoryStatus } from '#site/lib/views';

function factsOf({ branch, checkedAt }: RepositoryStatus): string {
  const tracked = branch === null ? 'Default branch' : `Branch ${branch}`;
  const checked = checkedAt === null ? 'never checked' : `checked ${ago(checkedAt)}`;
  return `${tracked} · ${checked}`;
}

function Heading({
  repository,
  children,
}: Readonly<{ repository: RepositoryStatus; children: ReactNode }>) {
  return (
    <Row gap={12} wrap between align="center">
      <Column gap={2} shrink={1} minW={0}>
        <Text variant="label">{repository.id}</Text>
        <Text variant="meta" color="textDim">
          {factsOf(repository)}
        </Text>
      </Column>
      <Row gap={10} align="center" minH={40}>
        {children}
      </Row>
    </Row>
  );
}

/**
 * One repository on the status page: the branch Lingua tracks, its last
 * check, where its sync stands, and, for a signed-in viewer while nothing
 * reads it, a way to sync it now.
 */
export function RepositoryRow({
  repository,
  canSync,
}: Readonly<{ repository: RepositoryStatus; canSync: boolean }>) {
  const syncing = useSyncNow(repository.id);
  const shown = syncing.live ?? repository;
  const sync = drivenSync(syncing, repository.sync);
  return (
    <Box bg="bg" border="border" radius="lg" px={14} py={12} gap={12}>
      <Heading repository={shown}>
        <SyncBadge sync={sync} />
        {canSync ? <SyncNow sync={sync} run={syncing.run} /> : null}
      </Heading>
      <SyncProgress sync={sync} />
      <SyncStopped sync={sync} error={syncing.error} />
      {shown.configError ? <SyncError error={shown.configError} /> : null}
    </Box>
  );
}
