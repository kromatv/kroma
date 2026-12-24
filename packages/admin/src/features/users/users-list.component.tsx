import type { AdminUser } from '@kromatv/client/admin';
import { useFormat, useT } from '@kromatv/ui';
import { Button, ListRow, Text } from '@kromatv/ui/kit';
import { MemberMarks } from '#admin/features/users/member-marks.component';
import { InvitationPill, MemberFace } from '#admin/features/users/users-member.component';
import { roleKey } from '#admin/features/users/users-role';
import { accessLabel } from '#admin/shared/access/library-visibility.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const FACE = 40;

/** What the member list says while the server holds no account. */
export function NoMembers({ onInvite }: Readonly<{ onInvite: () => void }>) {
  const t = useT();
  return (
    <EmptyNote icon="users" title="admin.usersEmpty" hint="admin.usersEmptyHint">
      <Button icon="plus" label={t('nav.inviteUser')} onPress={onInvite} />
    </EmptyNote>
  );
}

function Presence({ user }: Readonly<{ user: AdminUser }>) {
  const t = useT();
  const fmt = useFormat();
  if (user.online) {
    return <Text color="success">{t('admin.online')}</Text>;
  }
  return fmt.elapsed(user.lastSeen);
}

function Standing({ user }: Readonly<{ user: AdminUser }>) {
  const t = useT();
  return (
    <ListRow.Hint>
      {t(roleKey(user.role))}
      {user.libraries ? ` · ${accessLabel(user.libraries, t)}` : null}
      {' · '}
      <Presence user={user} />
    </ListRow.Hint>
  );
}

function Marks({ user }: Readonly<{ user: AdminUser }>) {
  return (
    <>
      <MemberMarks user={user} />
      {user.invitation ? <InvitationPill state={user.invitation} /> : null}
    </>
  );
}

const isMarked = (user: AdminUser) => Boolean(user.kids || user.resetRequested || user.invitation);

function MemberRow({ user, onEdit }: Readonly<{ user: AdminUser; onEdit: () => void }>) {
  const t = useT();
  return (
    <ListRow.Root chevron onPress={onEdit}>
      <ListRow.Leading>
        <MemberFace user={user} size={FACE} />
      </ListRow.Leading>
      <ListRow.Label>{user.username}</ListRow.Label>
      <ListRow.Hint lines={1}>{user.email ?? t('admin.waitingNoAddress')}</ListRow.Hint>
      <Standing user={user} />
      {isMarked(user) ? (
        <ListRow.Trailing>
          <Marks user={user} />
        </ListRow.Trailing>
      ) : null}
    </ListRow.Root>
  );
}

/** What the list and the table of members both take. */
export interface MembersProps {
  users: readonly AdminUser[];
  onEdit: (user: AdminUser) => void;
  onInvite: () => void;
}

/** The server's accounts on a phone, one row each: who it is, their role and
 *  when they were last there. A row opens the account. */
export function MembersList({ users, onEdit, onInvite }: Readonly<MembersProps>) {
  if (users.length === 0) {
    return <NoMembers onInvite={onInvite} />;
  }
  return (
    <ListRow.Group>
      {users.map((user) => (
        <MemberRow key={user.id} user={user} onEdit={() => onEdit(user)} />
      ))}
    </ListRow.Group>
  );
}
