import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  classes,
  Icon,
  Section,
  Surface,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { createFileRoute } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { ExportModal, ImportModal, isEncryptedFile } from '#web/features/admin/backup-modals';
import { BackupScheduleSection } from '#web/features/admin/backup-schedule.component';
import { Denied, PageHeader, useCap } from '#web/features/admin/shell';

const sDefinition = styles({ hidden: { display: 'none' } });
export const Route = createFileRoute('/admin/backup')({
  component: BackupPage,
});

function BackupPage() {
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
      <Text variant="meta" color="text/70">
        {t('admin.backupWarning')}
      </Text>
    </Surface>
  );
}

function ExportSection() {
  const t = useT();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.backupExportTitle')}</Section.Title>
      </Section.Header>
      <ActionRow
        desc={t('admin.backupExportDesc')}
        action={
          <Button
            variant="outline"
            active
            size="sm"
            icon="download"
            label={t('admin.backupExport')}
            onPress={() => void ExportModal.call()}
          />
        }
      />
    </Section.Root>
  );
}

function ImportSection() {
  const t = useT();
  const [notice, setNotice] = useState<string | null>(null);
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.backupImportTitle')}</Section.Title>
      </Section.Header>
      <ActionRow
        desc={t('admin.backupImportDesc')}
        action={<ImportPicker onNotice={setNotice} />}
      />
      {notice ? (
        <Text variant="meta" color="success" mt={12}>
          {notice}
        </Text>
      ) : null}
    </Section.Root>
  );
}

async function restoreFrom(file: File): Promise<string | null> {
  const encrypted = await isEncryptedFile(file);
  return ImportModal.call({ file, encrypted });
}

function ImportPicker({ onNotice }: Readonly<{ onNotice: (notice: string | null) => void }>) {
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFilePicked(file: File) {
    onNotice(null);
    onNotice(await restoreFrom(file));
  }

  return (
    <>
      <BackupFileInput inputRef={fileRef} onPicked={(file) => void onFilePicked(file)} />
      <Button
        variant="outline"
        active
        size="sm"
        icon="upload"
        label={t('admin.backupImport')}
        onPress={() => fileRef.current?.click()}
      />
    </>
  );
}

function takeFile(input: HTMLInputElement): File | undefined {
  const file = input.files?.[0];
  input.value = '';
  return file;
}

function BackupFileInput({
  inputRef,
  onPicked,
}: Readonly<{
  inputRef: React.RefObject<HTMLInputElement | null>;
  onPicked: (file: File) => void;
}>) {
  const s = useStyles(sDefinition);
  return (
    <input
      ref={inputRef}
      type="file"
      accept=".zip,.kroma,.json,application/zip,application/json"
      className={classes(s.hidden)}
      onChange={(e) => {
        const file = takeFile(e.target);
        if (file) {
          onPicked(file);
        }
      }}
    />
  );
}

function ActionRow({ desc, action }: Readonly<{ desc: string; action: React.ReactNode }>) {
  return (
    <Surface
      elevated
      pad="none"
      border="border"
      row
      align="center"
      justify="space-between"
      gap={20}
      px={22}
      py={18}
    >
      <Text variant="meta" color="textDim" maxW={640}>
        {desc}
      </Text>
      <Box shrink={0}>{action}</Box>
    </Surface>
  );
}
