import { Denied, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { ListRow, PageHeader, Section } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { ExportModal } from '#admin/features/backup/backup-export.component';
import { BACKUP_KINDS, isEncryptedBackup } from '#admin/features/backup/backup-file';
import { ImportModal } from '#admin/features/backup/backup-import.component';
import { BackupScheduleSection } from '#admin/features/backup/backup-schedule.component';
import { RestoredNotice } from '#admin/features/backup/restored-notice.component';
import type { RestoredBackup } from '#admin/features/backup/use-backup-restore.hook';

function useRestoreFromFile() {
  const { pickFile } = useAdminPlatform();
  const [restored, setRestored] = useState<RestoredBackup | null>(null);
  const restore = async () => {
    const file = await pickFile(BACKUP_KINDS);
    if (file) {
      setRestored(null);
      const encrypted = await isEncryptedBackup(file.data);
      setRestored(await ImportModal.call({ file, encrypted }));
    }
  };
  return { restored, restore };
}

function FileSection() {
  const t = useT();
  const { restored, restore } = useRestoreFromFile();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.backupFileTitle')}</Section.Title>
      </Section.Header>
      <ListRow.Group>
        <ListRow.Root icon="download" onPress={() => void ExportModal.call()}>
          <ListRow.Label>{t('admin.backupExportTitle')}</ListRow.Label>
          <ListRow.Hint>{t('admin.backupExportDesc')}</ListRow.Hint>
        </ListRow.Root>
        <ListRow.Root icon="upload" onPress={() => void restore()}>
          <ListRow.Label>{t('admin.backupImportTitle')}</ListRow.Label>
          <ListRow.Hint>{t('admin.backupImportHint')}</ListRow.Hint>
        </ListRow.Root>
      </ListRow.Group>
      <Section.Footer>{t('admin.backupWarning')}</Section.Footer>
      {restored ? <RestoredNotice restored={restored} /> : null}
    </Section.Root>
  );
}

/** The backup console: what a backup holds, the backups the server saves by
 *  itself, and, for an owner who manages accounts, the export of one to a file
 *  and the restore of one from a file. */
export function BackupScreen() {
  const t = useT();
  const canManage = useCap('settings.manage');
  const holdsAccounts = useCap('users.manage');
  if (!canManage) {
    return <Denied />;
  }
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.backupTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.backupSub')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <BackupScheduleSection />
      {holdsAccounts ? <FileSection /> : null}
    </>
  );
}
