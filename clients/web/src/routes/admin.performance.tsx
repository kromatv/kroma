import { PERF_TABS, PERF_WINDOWS, PerformanceScreen } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

const Search = z.object({
  tab: z.enum(PERF_TABS).optional().catch(undefined),
  window: z.enum(PERF_WINDOWS).optional().catch(undefined),
  scope: z.string().optional().catch(undefined),
  segment: z.string().optional().catch(undefined),
  slow: z.string().optional().catch(undefined),
});

export const Route = createFileRoute('/admin/performance')({
  validateSearch: (raw: Record<string, unknown>) => Search.parse(raw),
  component: PerformanceRoute,
});

function PerformanceRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <PerformanceScreen
      search={search}
      onSearch={(next) => void navigate({ search: next, replace: true })}
    />
  );
}
