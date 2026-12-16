import { apiErrorText } from '@kromatv/client';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Dialog, Field } from '@kromatv/ui/kit';
import { useState } from 'react';
import { createCallable } from 'react-call';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { backupFileName } from '#admin/features/backup/backup-file';
import { SwitchRow } from '#admin/features/backup/backup-dialog-parts.component';
import { DialogError } from '#admin/shared/dialogs/dialog-error.component';

function useExport(onSaved: () => void) {
  const t = useT();
  const { client } = useAdminHost();
  const { saveFile } = useAdminPlatform();
  const [encrypt, setEncrypt] = useState(false);
  const [password, setPassword] = useState('');
  const action = useAsyncAction();
  const secret = encrypt ? password.trim() : '';
  const run = () =>
    action.run(
      async () => {
        const archive = await client.admin.backup.export(secret || undefined);
        if (await saveFile(archive, backupFileName(new Date()))) {
          onSaved();
        }
      },
      (e) => apiErrorText(e, t('admin.backupExportFailed')),
    );
  const ready = !encrypt || secret.length > 0;
  return {
    encrypt,
    setEncrypt,
    password,
    setPassword,
    ready,
    run,
    busy: action.busy,
    error: action.error,
  };
}

type Export = ReturnType<typeof useExport>;

function ExportChoices({ backup }: Readonly<{ backup: Export }>) {
  const t = useT();
  return (
    <>
      <SwitchRow
        label={t('admin.backupEncrypt')}
        hint={t('admin.backupEncryptHint')}
        on={backup.encrypt}
        onChange={backup.setEncrypt}
      />
      {backup.encrypt ? (
        <Field.Root label={t('admin.backupPassword')}>
          <Field.Input
            type="password"
            icon="lock"
            value={backup.password}
            onValueChange={backup.setPassword}
          />
          <Field.Hint>{t('admin.backupPasswordHint')}</Field.Hint>
        </Field.Root>
      ) : null}
      <DialogError error={backup.error} />
    </>
  );
}

/** The export of the server's settings and accounts to a file the owner keeps,
 *  encrypted with a password when they ask for it. Resolves true once the file
 *  was saved. */
export const ExportModal = createCallable<void, boolean>(({ call }) => {
  const t = useT();
  const backup = useExport(() => call.end(true));
  const close = () => call.end(false);
  return (
    <Dialog.Root
      open
      title={t('admin.backupExportTitle')}
      width="md"
      onClose={backup.busy ? undefined : close}
    >
      <ExportChoices backup={backup} />
      <Dialog.Actions
        onCancel={close}
        cancelLabel={t('common.cancel')}
        onConfirm={() => void backup.run()}
        confirmLabel={backup.busy ? t('admin.backupExporting') : t('admin.backupExport')}
        busy={backup.busy}
        disabled={!backup.ready}
      />
    </Dialog.Root>
  );
});
