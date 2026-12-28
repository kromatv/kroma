import { useT } from '@kromatv/ui';
import { Callout } from '@kromatv/ui/kit';
import type { RestoredBackup } from '#admin/features/backup/use-backup-restore.hook';
import { useModuleName } from '#admin/shared/module-api/module-name.hook';

/** What a restore did: the accounts it brought back, and the modules whose data
 *  is still only in the backup. */
export function RestoredNotice({ restored }: Readonly<{ restored: RestoredBackup }>) {
  const t = useT();
  const moduleName = useModuleName();
  const modules = restored.leftOut.map((id) => moduleName(id) ?? id).join(', ');
  return (
    <>
      <Callout.Root tone="success">
        <Callout.Title>{t('admin.backupImported', { users: restored.users })}</Callout.Title>
      </Callout.Root>
      {modules ? (
        <Callout.Root tone="danger">
          <Callout.Title>{t('admin.backupLeftOut', { modules })}</Callout.Title>
          <Callout.Detail>{t('admin.backupLeftOutHint')}</Callout.Detail>
        </Callout.Root>
      ) : null}
    </>
  );
}
