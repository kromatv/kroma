import type { AdminUser } from '@kromatv/client/admin';
import type { Invite } from '@kromatv/client/accounts';
import { takeKidsProfileAsk } from '@kromatv/core';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, Grid, PageHeader, Section, StatCard } from '@kromatv/ui/kit';
import { useEffect } from 'react';
import { CapGate } from '#admin/cap-gate.component';
import { EditUserModal } from '#admin/users-edit-modal.component';
import { InviteModal } from '#admin/users-invite-modal.component';
import { JoinRequests } from '#admin/users-join-requests.component';
import { KidsModal } from '#admin/users-kids-modal.component';
import { PendingInvite } from '#admin/users-pending-invite.component';
import { MembersTable } from '#admin/users-table.component';

const USERS_POLL_MS = 8000;
const INVITES_POLL_MS = 15000;

function afterYes(shown: Promise<unknown>, reload: () => Promise<unknown>) {
  void shown.then((yes) => (yes ? reload() : undefined));
}

function useMembers() {
  const { client } = useAdminHost();
  const users = usePoll(['admin', 'users'], () => client.admin.users(), USERS_POLL_MS);
  const invites = usePoll(['admin', 'invites'], () => client.accounts.invites(), INVITES_POLL_MS);
  return {
    users: users.data?.users ?? null,
    invites: invites.data ?? [],
    reload: users.reload,
    reloadInvites: invites.reload,
    invite: () => afterYes(InviteModal.call(), invites.reload),
    addKids: () => afterYes(KidsModal.call(), users.reload),
    edit: (user: AdminUser) => afterYes(EditUserModal.call({ user }), users.reload),
  };
}

function useAskedKidsForm(open: () => void) {
  const { user } = useAdminHost();
  const userId = user?.id;
  useEffect(() => {
    if (userId && takeKidsProfileAsk(userId)) {
      open();
    }
  }, [userId, open]);
}

function UsersStats({
  users,
  invites,
}: Readonly<{ users: readonly AdminUser[]; invites: number }>) {
  const t = useT();
  const online = users.filter((u) => u.online).length;
  return (
    <Box mt={24}>
      <Grid min={200} gap={16}>
        <StatCard.Root>
          <StatCard.Label>{t('admin.statUsers')}</StatCard.Label>
          <StatCard.Value unit={t('admin.statAccounts')}>{users.length}</StatCard.Value>
        </StatCard.Root>
        <StatCard.Root>
          <StatCard.Label>{t('admin.statOnline')}</StatCard.Label>
          <StatCard.Value unit={t('admin.statNow')} color="success">
            {online}
          </StatCard.Value>
        </StatCard.Root>
        <StatCard.Root>
          <StatCard.Label>{t('admin.statInvites')}</StatCard.Label>
          <StatCard.Value unit={t('admin.statPending')} color="accent">
            {invites}
          </StatCard.Value>
        </StatCard.Root>
      </Grid>
    </Box>
  );
}

function PendingInvites({
  invites,
  onChange,
}: Readonly<{ invites: Invite[]; onChange: () => void }>) {
  const t = useT();
  if (invites.length === 0) {
    return null;
  }
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.pendingInvites')}</Section.Title>
      </Section.Header>
      <Box gap={12}>
        {invites.map((inv) => (
          <PendingInvite key={inv.token} inv={inv} onChange={onChange} />
        ))}
      </Box>
    </Section.Root>
  );
}

function UsersPage() {
  const t = useT();
  const members = useMembers();
  useAskedKidsForm(members.addKids);
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.usersTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.usersSub')}</PageHeader.Subtitle>
        <PageHeader.Actions>
          <Button variant="glass" label={t('admin.addKids')} onPress={members.addKids} />
          <Button icon="plus" label={t('nav.inviteUser')} onPress={members.invite} />
        </PageHeader.Actions>
      </PageHeader.Root>
      <UsersStats users={members.users ?? []} invites={members.invites.length} />
      <JoinRequests onApproved={() => void members.reload()} />
      <Section.Root mt={28}>
        <Section.Header>
          <Section.Title>{t('admin.membersSharing')}</Section.Title>
        </Section.Header>
        <MembersTable users={members.users} onEdit={members.edit} onInvite={members.invite} />
      </Section.Root>
      <PendingInvites invites={members.invites} onChange={() => void members.reloadInvites()} />
    </>
  );
}

/** The server's members, its invitations and the people asking to join, for an
 *  account that may manage them. */
export function UsersScreen() {
  return (
    <CapGate cap="users.manage">
      <UsersPage />
    </CapGate>
  );
}
