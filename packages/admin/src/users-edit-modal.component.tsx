import type { AdminUser } from '@kromatv/client/admin';
import type { MessageKey } from '@kromatv/i18n';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, ConfirmHost, Dialog, Field, Text, useConfirm } from '@kromatv/ui/kit';
import { useState } from 'react';
import { createCallable } from 'react-call';
import { type AccountDraft, useAccountDraft } from '#admin/account-draft.hook';
import { LibraryVisibility } from '#admin/library-visibility.component';
import { ProfileRestrictions } from '#admin/profile-restrictions.component';
import { AccountLinks } from '#admin/users-account-links.component';
import { WaitingInvitation } from '#admin/users-invitation.component';
import { PermPicker } from '#admin/users-permissions';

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
    save: () => settle(() => client.admin.updateUser(user.id, draft.body()), 'admin.updateFailed'),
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

interface ActionsProps {
  user: AdminUser;
  changes: Changes;
  onCancel: () => void;
}

function EditActions({ user, changes, onCancel }: Readonly<ActionsProps>) {
  const t = useT();
  const { user: me } = useAdminHost();
  const remove = useRemoval(user, changes.drop);
  return (
    <Dialog.Actions
      onCancel={onCancel}
      cancelLabel={t('common.cancel')}
      onConfirm={() => void changes.save()}
      confirmLabel={changes.busy ? t('common.saving') : t('common.save')}
      busy={changes.busy}
    >
      <Button
        variant="dangerGhost"
        size="sm"
        label={t('admin.deleteAccount')}
        onPress={() => void remove()}
        disabled={changes.busy || me?.id === user.id}
      />
    </Dialog.Actions>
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
        <UserFields draft={draft} error={changes.error} />
        <AccountAccess user={user} onMinted={() => setInvited(true)} />
      </ConfirmHost>
      <Dialog.Footer>
        <ConfirmHost>
          <EditActions user={user} changes={changes} onCancel={() => end(invited)} />
        </ConfirmHost>
      </Dialog.Footer>
    </Dialog.Root>
  );
}

/** Edit a user (name, permissions, library visibility, email verification,
 * access recovery, with a guarded delete). An account that waits gets its
 * invitation instead of a reset. Resolves `true` when the user was saved,
 * deleted or given a new invitation (the caller refreshes), `false` on
 * dismiss. */
export const EditUserModal = createCallable<{ user: AdminUser }, boolean>(({ call, user }) => (
  <EditUser user={user} end={(changed) => call.end(changed)} />
));
