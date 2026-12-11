import { RequestDetailScreen } from '@kromatv/admin';
import { RequestId } from '@kromatv/client/requests';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/requests/$id')({
  component: RequestDetailRoute,
});

function RequestDetailRoute() {
  const { id } = Route.useParams();
  return <RequestDetailScreen id={RequestId.parse(id)} />;
}
