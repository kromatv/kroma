import type { Permission } from '@kromatv/client/accounts';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Callout, Dialog, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { createCallable } from 'react-call';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { CopyableLink } from '#admin/features/users/copyable-link.component';
import { invitationLink } from '#admin/features/users/invitation-link';
import { PermPicker, usePermissionSet } from '#admin/shared/access/users-permissions';

function useInviteLink() {
  const { client } = useAdminHost();
  const { origin } = useAdminPlatform();
  const [link, setLink] = useState<string | null>(null);
  const { busy, run } = useAsyncAction();
  const create = (perms: ReadonlySet<Permission>) =>
    run(async () => {
      setLink(
        invitationLink(await client.accounts.createInvite({ permissions: [...perms] }), origin),
      );
    });
  return { link, busy, create };
}

interface ActionsProps {
  invite: ReturnType<typeof useInviteLink>;
  perms: ReadonlySet<Permission>;
  onClose: () => void;
}

function InviteActions({ invite, perms, onClose }: Readonly<ActionsProps>) {
  const t = useT();
  if (invite.link !== null) {
    return <Dialog.Actions onCancel={onClose} cancelLabel={t('common.close')} />;
  }
  return (
    <Dialog.Actions
      onCancel={onClose}
      cancelLabel={t('common.cancel')}
      onConfirm={() => void invite.create(perms)}
      confirmLabel={invite.busy ? t('common.creating') : t('admin.createLink')}
      busy={invite.busy}
      disabled={perms.size === 0}
    />
  );
}

function Invite({ end }: Readonly<{ end: (made: boolean) => void }>) {
  const t = useT();
  const [perms, toggle] = usePermissionSet(['playback']);
  const invite = useInviteLink();
  const close = () => end(invite.link !== null);
  return (
    <Dialog.Root open title={t('nav.inviteUser')} onClose={close} width="lg">
      <Box>
        <Text variant="meta" color="textDim" mb={16}>
          {t('admin.inviteIntro')}
        </Text>
        <PermPicker selected={perms} toggle={toggle} />
      </Box>
      {invite.link ? (
        <Callout.Root tone="accent">
          <Callout.Title>{t('admin.inviteLink')}</Callout.Title>
          <CopyableLink label={t('admin.inviteLink')} link={invite.link} />
        </Callout.Root>
      ) : null}
      <Dialog.Footer>
        <InviteActions invite={invite} perms={perms} onClose={close} />
      </Dialog.Footer>
    </Dialog.Root>
  );
}

/** Create an invite link. Resolves `true` if an invite was created (the caller
 * refreshes the pending list), `false` if dismissed without creating one. */
export const InviteModal = createCallable<void, boolean>(({ call }) => (
  <Invite end={(made) => call.end(made)} />
));
