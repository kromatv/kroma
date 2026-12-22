import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { ResetPage } from '#web/features/accounts/token/reset-page.component';

const Search = z.object({
  token: z.string().optional().catch(undefined),
  code: z.string().optional().catch(undefined),
});

export const Route = createFileRoute('/reset')({
  validateSearch: (raw: Record<string, unknown>) => Search.parse(raw),
  component: ResetRoute,
});

function ResetRoute() {
  return <ResetPage {...Route.useSearch()} />;
}
