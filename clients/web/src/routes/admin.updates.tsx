import { UpdatesScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { reloadConsole } from '#web/features/admin/reload-console';

const Search = z.object({
  restart: z.boolean().optional().catch(undefined),
});

export const Route = createFileRoute('/admin/updates')({
  validateSearch: (raw: Record<string, unknown>) => Search.parse(raw),
  component: UpdatesRoute,
});

function UpdatesRoute() {
  const { restart } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <UpdatesScreen
      restartAsked={restart}
      onRestartClosed={() => void navigate({ search: {}, replace: true })}
      onRestarted={() => void reloadConsole()}
    />
  );
}
