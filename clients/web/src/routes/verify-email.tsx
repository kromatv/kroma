import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { VerifyEmailPage } from '#web/features/accounts/token/verify-email-page.component';

const Search = z.object({
  token: z.string().optional().catch(undefined),
  activate: z.string().nonempty().optional().catch(undefined),
  ip: z.string().nonempty().optional().catch(undefined),
});

export const Route = createFileRoute('/verify-email')({
  validateSearch: (raw: Record<string, unknown>) => Search.parse(raw),
  component: VerifyEmailRoute,
});

function VerifyEmailRoute() {
  return <VerifyEmailPage {...Route.useSearch()} />;
}
