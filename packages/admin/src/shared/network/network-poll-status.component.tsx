import { TableSkeleton } from '@kromatv/ui/kit';
import { NetworkLoadFailed } from '#admin/shared/network/network-load-failed.component';

interface PolledState {
  data: unknown;
  failed: boolean;
  error: unknown;
}

/** What a polled tab shows above its data: why the last poll failed, or a
 *  skeleton of `rows` lines while the first answer is on its way. */
export function PollStatus({ poll, rows }: Readonly<{ poll: PolledState; rows: number }>) {
  if (poll.failed) {
    return <NetworkLoadFailed error={poll.error} />;
  }
  return poll.data === null ? <TableSkeleton rows={rows} /> : null;
}
