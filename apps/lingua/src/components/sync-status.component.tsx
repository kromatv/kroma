import { Badge } from '@kromatv/ui/kit/atoms/badge';
import { Box, Column } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { Progress } from '@kromatv/ui/kit/atoms/progress';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { Callout } from '@kromatv/ui/kit/molecules/callout';
import { syncFacts } from '#site/lib/sync-facts';
import type { SyncState } from '#site/lib/views';

/** Where a repository's sync stands, as one badge. */
export function SyncBadge({ sync }: Readonly<{ sync: SyncState }>) {
  const { tone, label } = syncFacts(sync);
  return (
    <Box>
      <Badge tone={tone}>{label}</Badge>
    </Box>
  );
}

/** How far a sync has read, while it reads; nothing otherwise. */
export function SyncProgress({ sync }: Readonly<{ sync: SyncState }>) {
  if (sync.kind !== 'reading') {
    return null;
  }
  const facts = syncFacts(sync);
  return (
    <Column gap={6} accessibilityLiveRegion="polite">
      <Progress
        value={facts.ratio ?? 0}
        indeterminate={facts.ratio === null}
        thickness={4}
        color="accent"
        label="Files read"
      />
      <Text variant="meta" color="textDim">
        {facts.detail}
      </Text>
    </Column>
  );
}

/** Why the last sync of a repository stopped: `error`, when the page's own sync hit one, or what the last pass left. */
export function SyncStopped({ sync, error }: Readonly<{ sync: SyncState; error: string | null }>) {
  const why = error ?? (sync.kind === 'failed' ? sync.error : null);
  if (why === null) {
    return null;
  }
  return (
    <Callout.Root tone="danger" size="sm" icon="alert-triangle">
      <Callout.Title>The last sync stopped</Callout.Title>
      <Callout.Detail>{why}</Callout.Detail>
    </Callout.Root>
  );
}

/** Starts a sync of a repository, while nothing reads it. */
export function SyncNow({ sync, run }: Readonly<{ sync: SyncState; run: () => Promise<void> }>) {
  if (sync.kind === 'reading') {
    return null;
  }
  return (
    <Button variant="ghost" size="sm" icon="refresh" label="Sync now" onPress={() => void run()} />
  );
}
