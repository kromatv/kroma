import { TableSkeleton } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ReadFailed } from '#admin/shared/page/read-failed.component';

/** What a page is told of a read, as `usePoll` answers it. */
export interface PolledState<T = unknown> {
  data: T | null;
  failed: boolean;
  error: unknown;
}

interface PollStatusProps {
  poll: PolledState;
  rows?: number;
  children?: ReactNode;
}

/** What a page shows above its data: why the last read failed, or, while the
 *  first answer is on its way, `children`, a skeleton of `rows` lines left out. */
export function PollStatus({ poll, rows = 8, children }: Readonly<PollStatusProps>) {
  if (poll.failed) {
    return <ReadFailed error={poll.error} />;
  }
  return poll.data === null ? (children ?? <TableSkeleton rows={rows} />) : null;
}

interface PolledProps<T> extends Pick<PollStatusProps, 'rows'> {
  poll: PolledState<T>;
  waiting?: ReactNode;
  children: (data: T) => ReactNode;
}

/** A read that says why it failed only until its first answer: later failures
 *  leave that answer as it stands. For a page of many small reads. */
export function firstRead<T>(poll: PolledState<T>): PolledState<T> {
  return { ...poll, failed: poll.failed && poll.data === null };
}

/** A read and what it draws: the read's status, `waiting` standing in for the
 *  skeleton, then `children` for the last answer it gave. */
export function Polled<T>({ poll, rows, waiting, children }: Readonly<PolledProps<T>>) {
  return (
    <>
      <PollStatus poll={poll} rows={rows}>
        {waiting}
      </PollStatus>
      {poll.data === null ? null : children(poll.data)}
    </>
  );
}
