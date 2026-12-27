import { useT } from '@kromatv/ui';
import { Dialog, Field, Text } from '@kromatv/ui/kit';
import { createCallable } from 'react-call';
import type { PickedFile } from '#admin/shared/platform/admin-platform';
import { SwitchRow } from '#admin/features/backup/backup-dialog-parts.component';
import { DialogError } from '#admin/shared/dialogs/dialog-error.component';
import { confirmLabelKey, type RemovedLibraries } from '#admin/features/backup/backup-restore';
import {
  type RestoredBackup,
  useBackupRestore,
} from '#admin/features/backup/use-backup-restore.hook';

type Restore = ReturnType<typeof useBackupRestore>;

interface ImportRequest {
  file: PickedFile;
  encrypted: boolean;
}

function RemovedList({ libraries }: Readonly<{ libraries: RemovedLibraries }>) {
  const t = useT();
  return (
    <>
      <Text variant="body">{t('admin.backupResetRemoves')}</Text>
      {libraries.map((library) => (
        <Text key={library.id} variant="label">
          {library.name}
        </Text>
      ))}
    </>
  );
}

function FileFields({ request, restore }: Readonly<{ request: ImportRequest; restore: Restore }>) {
  const t = useT();
  return (
    <>
      <Field.Root label={t('admin.backupFile')}>
        <Field.Input readOnly icon="file-zip" value={request.file.name} />
      </Field.Root>
      {request.encrypted ? (
        <Field.Root label={t('admin.backupPassword')}>
          <Field.Input
            type="password"
            icon="lock"
            value={restore.password}
            onValueChange={restore.setPassword}
          />
          <Field.Hint>{t('admin.backupEncryptedFile')}</Field.Hint>
        </Field.Root>
      ) : null}
    </>
  );
}

function RestoreChoices({
  request,
  restore,
}: Readonly<{ request: ImportRequest; restore: Restore }>) {
  const t = useT();
  return (
    <>
      <FileFields request={request} restore={restore} />
      <SwitchRow
        label={t('admin.backupReset')}
        hint={t('admin.backupResetHint')}
        on={restore.reset}
        onChange={restore.setReset}
      />
      <Text variant="meta" color="textDim">
        {t('admin.backupImportDesc')}
      </Text>
    </>
  );
}

function ImportBody({ request, restore }: Readonly<{ request: ImportRequest; restore: Restore }>) {
  return (
    <>
      {restore.removing ? (
        <RemovedList libraries={restore.removing} />
      ) : (
        <RestoreChoices request={request} restore={restore} />
      )}
      <DialogError error={restore.error} />
    </>
  );
}

function ImportActions({
  request,
  restore,
  onCancel,
}: Readonly<{ request: ImportRequest; restore: Restore; onCancel: () => void }>) {
  const t = useT();
  const { busy, removing } = restore;
  return (
    <Dialog.Actions
      onCancel={onCancel}
      cancelLabel={t('common.cancel')}
      onConfirm={() => void restore.run()}
      confirmLabel={t(confirmLabelKey({ busy, removing }))}
      destructive={removing !== null}
      busy={busy}
      disabled={request.encrypted && restore.password.trim().length === 0}
    />
  );
}

/** The restore of a picked backup: its password when it is encrypted, whether
 *  it replaces the server's libraries, the libraries a reset removes once the
 *  server named them, and then the restore. Resolves to what was restored, or
 *  null when the owner closed it. */
export const ImportModal = createCallable<ImportRequest, RestoredBackup | null>(
  ({ call, ...request }) => {
    const t = useT();
    const restore = useBackupRestore({
      file: request.file.data,
      encrypted: request.encrypted,
      onDone: (restored) => call.end(restored),
    });
    const close = () => call.end(null);
    return (
      <Dialog.Root
        open
        title={t('admin.backupImportTitle')}
        width="md"
        onClose={restore.busy ? undefined : close}
      >
        <ImportBody request={request} restore={restore} />
        <ImportActions request={request} restore={restore} onCancel={close} />
      </Dialog.Root>
    );
  },
);
