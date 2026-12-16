import { apiErrorText } from '@kromatv/client';
import type { JoinRequest } from '@kromatv/client/sso';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Dialog, Field, Text } from '@kromatv/ui/kit';
import { createCallable } from 'react-call';
import {
  type AccountDraft,
  type AccountStart,
  useAccountDraft,
} from '#admin/features/users/account-draft.hook';
import { LibraryVisibility } from '#admin/shared/access/library-visibility.component';
import { PermPicker } from '#admin/shared/access/users-permissions';

interface FieldsProps {
  request: JoinRequest;
  draft: AccountDraft;
  error: string | null;
}

function ApproveFields({ request, draft, error }: Readonly<FieldsProps>) {
  const t = useT();
  return (
    <>
      <Text variant="meta" color="textDim">
        {t('admin.joinApproveIntro', { email: request.email, provider: request.provider })}
      </Text>
      <Field.Root label={t('admin.name')} error={error ?? undefined}>
        <Field.Input icon="user" value={draft.name} onValueChange={draft.setName} />
        <Field.Hint />
      </Field.Root>
      <PermPicker selected={draft.perms} toggle={draft.toggle} />
      <LibraryVisibility granted={draft.granted} onChange={draft.setGranted} />
    </>
  );
}

const FIRST_PERMISSIONS: AccountStart['permissions'] = ['playback'];

function useApproval(request: JoinRequest, end: (made: boolean) => void) {
  const t = useT();
  const draft = useAccountDraft({
    username: request.username,
    permissions: FIRST_PERMISSIONS,
    libraries: null,
  });
  const { client } = useAdminHost();
  const { busy, error, run } = useAsyncAction();
  const approve = () =>
    run(
      async () => {
        await client.sso.approve(request.id, draft.body());
        end(true);
      },
      (e) => apiErrorText(e, t('admin.joinApproveFailed')),
    );
  return { draft, busy, error, approve };
}

function ApproveJoin({
  request,
  end,
}: Readonly<{ request: JoinRequest; end: (made: boolean) => void }>) {
  const t = useT();
  const { draft, busy, error, approve } = useApproval(request, end);
  return (
    <Dialog.Root
      open
      title={t('admin.joinApproveTitle', { name: request.name ?? request.username })}
      onClose={() => end(false)}
      width="lg"
    >
      <ApproveFields request={request} draft={draft} error={error} />
      <Dialog.Footer>
        <Dialog.Actions
          onCancel={() => end(false)}
          cancelLabel={t('common.cancel')}
          onConfirm={() => void approve()}
          confirmLabel={busy ? t('common.creating') : t('admin.joinApprove')}
          busy={busy}
          disabled={draft.perms.size === 0 || !draft.name.trim()}
        />
      </Dialog.Footer>
    </Dialog.Root>
  );
}

/** Approve a join request: name the account and choose what it may do and
 * see. Resolves `true` when the account was created, `false` on dismiss. */
export const ApproveJoinModal = createCallable<{ request: JoinRequest }, boolean>(
  ({ call, request }) => <ApproveJoin request={request} end={(made) => call.end(made)} />,
);
