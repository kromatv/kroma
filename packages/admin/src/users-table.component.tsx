import type { AdminUser } from '@kromatv/client/admin';
import { Table } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import { Button, type ColorValue, EmptyState, type TableColumn, Text } from '@kromatv/ui/kit';
import { accessLabel } from '#admin/library-visibility.component';
import { Pill, PillDot } from '#admin/pill.component';
import { MemberIdentity } from '#admin/users-member.component';

const ROLES = ['admin.roleOwner', 'admin.roleMember', 'admin.roleRestricted'] as const;
type Role = (typeof ROLES)[number];

const ROLE_STYLES: Readonly<Record<Role, { ink: ColorValue; bg: ColorValue }>> = {
  'admin.roleOwner': { ink: 'accentText', bg: 'accentWash/16' },
  'admin.roleMember': { ink: 'success', bg: 'success/14' },
  'admin.roleRestricted': { ink: 'info', bg: 'info/14' },
};

const COLUMNS: readonly TableColumn[] = [
  { flex: 2.4, min: 140 },
  { flex: 1, min: 110 },
  { flex: 1.3, min: 140, from: 'md' },
  { flex: 1.2, min: 130, from: 'md' },
];

function roleKey(role: string): Role {
  return ROLES.find((key) => key === role) ?? 'admin.roleMember';
}

function LastSeenCell({ user }: Readonly<{ user: AdminUser }>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <Table.Cell row gap={8}>
      <PillDot tone={user.online ? 'success' : 'text/30'} size={7} />
      <Text variant="meta" color="textDim">
        {user.online ? t('admin.online') : fmt.elapsed(user.lastSeen)}
      </Text>
    </Table.Cell>
  );
}

function RoleCell({ role }: Readonly<{ role: string }>) {
  const t = useT();
  const key = roleKey(role);
  const style = ROLE_STYLES[key];
  return (
    <Table.Cell>
      <Pill ink={style.ink} bg={style.bg}>
        {t(key)}
      </Pill>
    </Table.Cell>
  );
}

function MemberRow({ user, onEdit }: Readonly<{ user: AdminUser; onEdit: () => void }>) {
  const t = useT();
  return (
    <Table.Row onPress={onEdit}>
      <Table.Cell row gap={14}>
        <MemberIdentity user={user} />
      </Table.Cell>
      <RoleCell role={user.role} />
      <Table.Cell>
        <Text variant="meta" color="textMuted">
          {accessLabel(user.libraries, t)}
        </Text>
      </Table.Cell>
      <LastSeenCell user={user} />
    </Table.Row>
  );
}

interface MembersTableProps {
  users: readonly AdminUser[] | null;
  onEdit: (user: AdminUser) => void;
  onInvite: () => void;
}

/** The server's accounts, one row each, with the role, the libraries they see
 *  and when they were last there. */
export function MembersTable({ users, onEdit, onInvite }: Readonly<MembersTableProps>) {
  const t = useT();
  return (
    <Table.Root columns={COLUMNS}>
      <Table.Header>
        <Table.Column>{t('admin.colUser')}</Table.Column>
        <Table.Column>{t('admin.colRole')}</Table.Column>
        <Table.Column>{t('admin.colAccess')}</Table.Column>
        <Table.Column>{t('admin.colLastActivity')}</Table.Column>
      </Table.Header>
      {users?.map((user) => (
        <MemberRow key={user.id} user={user} onEdit={() => onEdit(user)} />
      ))}
      {users?.length === 0 ? (
        <EmptyState.Root icon="users">
          <EmptyState.Title>{t('admin.usersEmpty')}</EmptyState.Title>
          <EmptyState.Hint>{t('admin.usersEmptyHint')}</EmptyState.Hint>
          <EmptyState.Actions>
            <Button icon="plus" label={t('nav.inviteUser')} onPress={onInvite} />
          </EmptyState.Actions>
        </EmptyState.Root>
      ) : null}
    </Table.Root>
  );
}
