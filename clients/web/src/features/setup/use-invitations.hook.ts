import { invitationLink } from '@kromatv/admin';
import { apiErrorText } from '@kromatv/client';
import type { Invite, InviteCreated, InviteToken, Permission } from '@kromatv/client/accounts';
import { useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const INVITES = ['setup', 'invites'] as const;

/** The invitations nobody has redeemed yet. */
export function openInvitations(invites: readonly Invite[]): Invite[] {
  return invites.filter((invite) => !invite.used);
}

function useCreatedLinks() {
  const [urls, setUrls] = useState<Record<string, string | null>>({});
  const keep = (created: InviteCreated) =>
    setUrls((before) => ({ ...before, [created.token]: created.url }));
  const linkOf = (invite: Invite) =>
    invitationLink({ url: urls[invite.token] ?? null, token: invite.token }, location.origin);
  return { keep, linkOf };
}

function useInvites() {
  const { client } = useWebRuntime();
  const queryClient = useQueryClient();
  const { data, error } = useQuery({
    queryKey: INVITES,
    queryFn: () => client.accounts.invites(),
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: INVITES });
  return { open: openInvitations(data ?? []), unread: error, refresh };
}

/** The invitations the server holds, and what the owner does with them. An
 * invitation cannot change once it exists, so new rights make a new link and
 * the old one stops working. `error` says why the server refused the last one,
 * and `unread` why it did not list them. */
export function useInvitations() {
  const { client } = useWebRuntime();
  const { open, unread, refresh } = useInvites();
  const { keep, linkOf } = useCreatedLinks();
  const t = useT();
  const { busy, error, run } = useAsyncAction();
  const ask = (work: () => Promise<void>) =>
    run(
      () => work().finally(refresh),
      (reason) => apiErrorText(reason, t('error.serverBody')),
    );
  const make = (permissions?: Permission[]) =>
    client.accounts.createInvite({ permissions }).then(keep);
  const create = (permissions?: Permission[]) => ask(() => make(permissions));
  const revoke = (token: InviteToken) => ask(() => client.accounts.revokeInvite(token));
  const change = (token: InviteToken, permissions: Permission[]) =>
    ask(() => client.accounts.revokeInvite(token).then(() => make(permissions)));
  return { open, unread, busy, error, create, revoke, change, linkOf };
}
