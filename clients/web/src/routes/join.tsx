import { InviteToken } from '@kromatv/client/accounts';
import { createFileRoute } from '@tanstack/react-router';
import { JoinPage } from '#web/features/accounts/join/join-page.component';

export const Route = createFileRoute('/join')({
  validateSearch: ({ invite }: Record<string, unknown>): { invite?: InviteToken } => ({
    invite: InviteToken.safeParse(invite).data,
  }),
  component: JoinRoute,
});

function JoinRoute() {
  return <JoinPage {...Route.useSearch()} />;
}
