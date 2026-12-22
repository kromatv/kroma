import { InviteToken } from '@kromatv/client/accounts';
import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { JoinPage } from '#web/features/accounts/join/join-page.component';

const Search = z.object({ invite: InviteToken.optional().catch(undefined) });

export const Route = createFileRoute('/join')({
  validateSearch: (raw: Record<string, unknown>) => Search.parse(raw),
  component: JoinRoute,
});

function JoinRoute() {
  return <JoinPage {...Route.useSearch()} />;
}
