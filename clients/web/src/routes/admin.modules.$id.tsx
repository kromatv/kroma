import { ModuleDetailScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/modules/$id')({
  component: ModuleDetailRoute,
});

function ModuleDetailRoute() {
  const { id } = Route.useParams();
  return <ModuleDetailScreen id={id} />;
}
