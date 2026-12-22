import { drivenSync } from '#site/lib/sync-facts';
import { usePollWhileReading } from '#site/lib/use-poll-while-reading.hook';
import { type SyncDrive, useSyncNow } from '#site/lib/use-sync-now.hook';
import type { ProjectView, SyncState } from '#site/lib/views';

/** Where the sync of the project on the page stands, asked again while another pass reads it, and `drive` to start one, for a signed-in viewer alone. */
export function useProjectSync(view: ProjectView): { sync: SyncState; drive: SyncDrive | null } {
  const syncing = useSyncNow(view.project.id);
  const sync = drivenSync(syncing, view.project.sync);
  usePollWhileReading(syncing.running ? [] : [sync]);
  return { sync, drive: view.viewer ? syncing : null };
}
