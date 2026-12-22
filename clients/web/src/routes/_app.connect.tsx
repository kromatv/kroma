import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { ConnectPage } from '#web/features/accounts/connect/connect-page.component';

const Search = z.object({
  code: z
    .union([z.string(), z.number().int().nonnegative().transform(String)])
    .optional()
    .catch(undefined),
});

export const Route = createFileRoute('/_app/connect')({
  validateSearch: (raw: Record<string, unknown>) => Search.parse(raw),
  component: ConnectRoute,
});

function ConnectRoute() {
  return <ConnectPage {...Route.useSearch()} />;
}
