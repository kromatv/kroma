import { MonitoringDetailScreen } from '@kromatv/admin';
import { RequestKind } from '@kromatv/client/requests';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/monitoring/$kind/$tmdbId')({
  component: MonitoringDetailRoute,
});

function MonitoringDetailRoute() {
  const { kind, tmdbId } = Route.useParams();
  return <MonitoringDetailScreen kind={RequestKind.parse(kind)} tmdbId={Number(tmdbId)} />;
}
