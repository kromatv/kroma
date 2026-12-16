import { Denied, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, Icon, PageHeader, Section, Surface, Text } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { ExportModal } from '#admin/features/backup/backup-export.component';
import { BACKUP_KINDS, isEncryptedBackup } from '#admin/features/backup/backup-file';
import { ImportModal } from '#admin/features/backup/backup-import.component';
import { BackupScheduleSection } from '#admin/features/backup/backup-schedule.component';

function BackupWarning() {
  const t = useT();
  return (
    <Surface
      elevated
      pad="none"
      border="border"
      row
      align="flex-start"
      gap={12}
      px={20}
      py={16}
      mt={24}
    >
      <Box mt={2} shrink={0}>
        <Icon name="alert-triangle" size={20} thickness={1.8} color="accent" />
      </Box>
      <Text variant="meta" color="text/70" grow={1} shrink={1} minW={0}>
        {t('admin.backupWarning')}
      </Text>
    </Surface>
  );
}

function ActionSection({
  title,
  desc,
  children,
}: Readonly<{ title: string; desc: string; children: ReactNode }>) {
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{title}</Section.Title>
      </Section.Header>
      <Surface
        elevated
        pad="none"
        border="border"
        row={{ base: false, md: true }}
        align={{ base: 'flex-start', md: 'center' }}
        justify="space-between"
        gap={{ base: 14, md: 20 }}
        px={22}
        py={18}
      >
        <Text variant="meta" color="textDim" maxW={640} shrink={1}>
          {desc}
        </Text>
        <Box shrink={0}>{children}</Box>
      </Surface>
    </Section.Root>
  );
}

function ExportSection() {
  const t = useT();
  return (
    <ActionSection title={t('admin.backupExportTitle')} desc={t('admin.backupExportDesc')}>
      <Button
        variant="outline"
        active
        size="sm"
        icon="download"
        label={t('admin.backupExport')}
        onPress={() => void ExportModal.call()}
      />
    </ActionSection>
  );
}

function useRestoreFromFile() {
  const { pickFile } = useAdminPlatform();
  const [notice, setNotice] = useState<string | null>(null);
  const restore = async () => {
    const file = await pickFile(BACKUP_KINDS);
    if (file) {
      setNotice(null);
      const encrypted = await isEncryptedBackup(file.data);
      setNotice(await ImportModal.call({ file, encrypted }));
    }
  };
  return { notice, restore };
}

function ImportSection() {
  const t = useT();
  const { notice, restore } = useRestoreFromFile();
  return (
    <>
      <ActionSection title={t('admin.backupImportTitle')} desc={t('admin.backupImportDesc')}>
        <Button
          variant="outline"
          active
          size="sm"
          icon="upload"
          label={t('admin.backupImport')}
          onPress={() => void restore()}
        />
      </ActionSection>
      {notice ? (
        <Text variant="meta" color="success" mt={12}>
          {notice}
        </Text>
      ) : null}
    </>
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
      <BackupWarning />
      <BackupScheduleSection />
      {holdsAccounts ? <ExportSection /> : null}
      {holdsAccounts ? <ImportSection /> : null}
    </>
  );
}
