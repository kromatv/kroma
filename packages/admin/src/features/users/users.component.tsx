import type { AdminUser } from '@kromatv/client/admin';
import type { Invite } from '@kromatv/client/accounts';
import { takeKidsProfileAsk } from '@kromatv/core';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Section } from '@kromatv/ui/kit';
import { useEffect } from 'react';
import { CapGate } from '#admin/shared/page/cap-gate.component';
import { ConsoleHeader } from '#admin/shared/console/console-header.component';
import { PageActions } from '#admin/shared/console/page-actions.component';
import { StatGrid } from '#admin/shared/stats/stat-grid.component';
import { EditUserModal } from '#admin/features/users/users-edit-modal.component';
import { InviteModal } from '#admin/features/users/users-invite-modal.component';
import { JoinRequests } from '#admin/features/users/users-join-requests.component';
import { KidsModal } from '#admin/features/users/users-kids-modal.component';
import { PendingInvite } from '#admin/features/users/users-pending-invite.component';
import { MembersTable } from '#admin/features/users/users-table.component';
import { Polled } from '#admin/shared/page/poll-status.component';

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
    users,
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
      <StatGrid
        stats={[
          { labelKey: 'admin.statUsers', value: users.length, unit: t('admin.statAccounts') },
          {
            labelKey: 'admin.statOnline',
            value: online,
            unit: t('admin.statNow'),
            color: 'success',
          },
          {
            labelKey: 'admin.statInvites',
            value: invites,
            unit: t('admin.statPending'),
            color: 'accent',
          },
        ]}
      />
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

function Members({ members }: Readonly<{ members: ReturnType<typeof useMembers> }>) {
  const t = useT();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.membersSharing')}</Section.Title>
      </Section.Header>
      <Polled poll={members.users}>
        {({ users }) => (
          <MembersTable users={users} onEdit={members.edit} onInvite={members.invite} />
        )}
      </Polled>
    </Section.Root>
  );
}

function UsersPage() {
  const t = useT();
  const members = useMembers();
  useAskedKidsForm(members.addKids);
  return (
    <>
      <ConsoleHeader
        title={t('admin.usersTitle')}
        subtitle={t('admin.usersSub')}
        aside={
          <PageActions
            primary={{ label: t('nav.inviteUser'), icon: 'plus', onPress: members.invite }}
            more={[{ label: t('admin.addKids'), icon: 'mood-kid', onPress: members.addKids }]}
          />
        }
      />
      <UsersStats users={members.users.data?.users ?? []} invites={members.invites.length} />
      <JoinRequests onApproved={() => void members.reload()} />
      <Members members={members} />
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
