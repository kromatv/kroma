import { Box } from '@kromatv/ui/kit';
import { RequestRow } from '#web/features/requests/mine/request-row.component';
import { useMyRequests } from '#web/features/requests/mine/use-my-requests.hook';
import { NoRequests } from '#web/features/requests/no-requests.component';
import { RequestCardSkeleton } from '#web/shared/ui/requests/request-card.component';

/** The reader's own requests, as the first tab of the requests page. */
export function MyRequestsList() {
  const { requests, isPending, progress, cancelling, cancel } = useMyRequests();
  if (isPending) {
    return <RequestCardSkeleton rows={4} />;
  }
  if (requests?.length === 0) {
    return <NoRequests icon="inbox" title="requests.myEmpty" />;
  }
  return (
    <Box gap={10}>
      {requests?.map((req) => (
        <RequestRow
          key={req.id}
          req={req}
          progress={progress[req.id]}
          busy={cancelling === req.id}
          onCancel={() => void cancel(req.id)}
        />
      ))}
    </Box>
  );
}
