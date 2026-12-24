import type { AdminUser } from '@kromatv/client/admin';
import type { MessageKey } from '@kromatv/i18n';
import { DeleteLine, useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, ConfirmHost, Dialog, Field, Text, useConfirm } from '@kromatv/ui/kit';
import { useState } from 'react';
import { createCallable } from 'react-call';
import { type AccountDraft, useAccountDraft } from '#admin/features/users/account-draft.hook';
import { KidsAvatar } from '#admin/features/users/kids-avatar.component';
import { LibraryVisibility } from '#admin/shared/access/library-visibility.component';
import { ProfileRestrictions } from '#admin/features/users/profile-restrictions.component';
import { AccountLinks } from '#admin/features/users/users-account-links.component';
import { WaitingInvitation } from '#admin/features/users/users-invitation.component';
import { PermPicker } from '#admin/shared/access/users-permissions';

function useUserChanges(user: AdminUser, draft: AccountDraft, end: (changed: boolean) => void) {
  const t = useT();
  const { client } = useAdminHost();
  const { busy, error, run } = useAsyncAction();
  const settle = (change: () => Promise<unknown>, failed: MessageKey) =>
    run(
      async () => {
        await change();
        end(true);
      },
      () => t(failed),
    );
  return {
    busy,
    error,
    save: () => settle(() => client.admin.updateUser(user.id, draft.patch()), 'admin.updateFailed'),
    drop: () => settle(() => client.admin.deleteUser(user.id), 'admin.deleteFailed'),
  };
}

function useRemoval(user: AdminUser, drop: () => Promise<void>) {
  const confirm = useConfirm();
  const t = useT();
  return async () => {
    const sure = await confirm({
      title: t('admin.deleteAccount'),
      message: t('admin.confirmDeleteUser', { name: user.username }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (sure) {
      await drop();
    }
  };
}

type Changes = ReturnType<typeof useUserChanges>;

function UserFields({ draft, error }: Readonly<{ draft: AccountDraft; error: string | null }>) {
  const t = useT();
  return (
    <>
      <Field.Root label={t('admin.name')}>
        <Field.Input icon="user" value={draft.name} onValueChange={draft.setName} />
      </Field.Root>
      <Box>
        <Text variant="overline" color="textDim" mb={8}>
          {t('admin.permissions')}
        </Text>
        <PermPicker selected={draft.perms} toggle={draft.toggle} />
        {error ? (
          <Text variant="meta" color="danger" mt={12}>
            {error}
          </Text>
        ) : null}
      </Box>
      <LibraryVisibility granted={draft.granted} onChange={draft.setGranted} />
    </>
  );
}

function DeleteAccount({ user, changes }: Readonly<{ user: AdminUser; changes: Changes }>) {
  const t = useT();
  const { user: me } = useAdminHost();
  const remove = useRemoval(user, changes.drop);
  return (
    <DeleteLine
      label={t('admin.deleteAccount')}
      onPress={() => void remove()}
      disabled={changes.busy || me?.id === user.id}
    />
  );
}

function AccountAccess({ user, onMinted }: Readonly<{ user: AdminUser; onMinted: () => void }>) {
  return (
    <>
      <ProfileRestrictions user={user} />
      {user.invitation ? (
        <WaitingInvitation user={user} onMinted={onMinted} />
      ) : (
        <AccountLinks user={user} />
      )}
    </>
  );
}

interface EditProps {
  user: AdminUser;
  end: (changed: boolean) => void;
}

function EditUser({ user, end }: Readonly<EditProps>) {
  const t = useT();
  const draft = useAccountDraft(user);
  const changes = useUserChanges(user, draft, end);
  const [invited, setInvited] = useState(false);
  return (
    <Dialog.Root
      open
      title={t('admin.editUser', { name: user.username })}
      onClose={() => end(invited)}
      width="lg"
    >
      <ConfirmHost>
        {user.kids ? (
          <KidsAvatar user={user} picked={draft.avatar} onPick={draft.setAvatar} />
        ) : null}
        <UserFields draft={draft} error={changes.error} />
        <AccountAccess user={user} onMinted={() => setInvited(true)} />
        <DeleteAccount user={user} changes={changes} />
      </ConfirmHost>
      <Dialog.Actions
        onCancel={() => end(invited)}
        cancelLabel={t('common.cancel')}
        onConfirm={() => void changes.save()}
        confirmLabel={changes.busy ? t('common.saving') : t('common.save')}
        busy={changes.busy}
      />
    </Dialog.Root>
  );
}

/** Edit a user (a Kids profile's avatar, name, permissions, library visibility,
 * email verification, access recovery, with a guarded delete). An account that
 * waits gets its invitation instead of a reset. Resolves `true` when the user
 * was saved, deleted or given a new invitation (the caller refreshes), `false`
 * on dismiss. */
export const EditUserModal = createCallable<{ user: AdminUser }, boolean>(({ call, user }) => (
  <EditUser user={user} end={(changed) => call.end(changed)} />
));
