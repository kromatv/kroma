import type { StoreBundleInspection } from '@kromatv/client/modules';
import { type ModuleWording, moduleWords } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Box, Callout, Dialog, Dropzone, Icon, Row, Text } from '@kromatv/ui/kit';
import { createCallable } from 'react-call';
import { useModuleData } from '#admin/features/modules/module-data.hook';
import { ModuleIcon } from '#admin/features/modules/module-icon.component';
import { type ModuleImport, useModuleImport } from '#admin/features/modules/use-module-import.hook';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { ConsentSummary } from '#admin/shared/module-permissions/module-permissions-consent.component';
import { consentOf } from '#admin/shared/module-permissions/module-permissions-sources';
import { ConsentPlaces } from '#admin/shared/module-permissions/module-places-section.component';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';

const BUNDLE_KINDS = ['.kmod', '.tar'];

interface BundleProps {
  bundle: StoreBundleInspection;
  words: ModuleWording;
}

function useBundleWords(bundle: StoreBundleInspection | null): ModuleWording | null {
  const locale = useLocale();
  return bundle && moduleWords({ ...bundle, description: bundle.description ?? '' }, locale);
}

function Refused({ title, error }: Readonly<{ title: string; error: string | null }>) {
  return error ? (
    <Callout.Root tone="danger">
      <Callout.Title>{title}</Callout.Title>
      <Callout.Detail>{error}</Callout.Detail>
    </Callout.Root>
  ) : null;
}

function PickStep({ busy, error, take }: Readonly<Pick<ModuleImport, 'busy' | 'error' | 'take'>>) {
  const t = useT();
  const { pickFile } = useAdminPlatform();
  return (
    <Box gap={16}>
      <Text variant="meta" color="textMuted">
        {t('admin.moduleStore.importHint')}
      </Text>
      <Dropzone.Root
        label={t('admin.moduleStore.importDrop')}
        accept={BUNDLE_KINDS.join(',')}
        loading={busy}
        onDrop={([file]) => take(file ? { name: file.name, data: file } : null)}
        onBrowse={() => void pickFile(BUNDLE_KINDS).then(take)}
      >
        <Dropzone.Icon name="package-import" />
        <Dropzone.Title>{t('admin.moduleStore.importDrop')}</Dropzone.Title>
        <Dropzone.Description>{t('admin.moduleStore.importBrowse')}</Dropzone.Description>
      </Dropzone.Root>
      <Refused title={t('admin.moduleStore.importUnreadable')} error={error} />
    </Box>
  );
}

function BundleHead({ bundle, words }: Readonly<BundleProps>) {
  const t = useT();
  const version = bundle.installedVersion
    ? t('admin.moduleStore.importReplaces', {
        version: bundle.version,
        installed: bundle.installedVersion,
      })
    : t('admin.moduleStore.importVersion', { version: bundle.version });
  return (
    <Row gap={16} align="center">
      <ModuleIcon src={bundle.icon} size={72} radius="xl" />
      <Box flex minW={0} gap={2}>
        <Text variant="title">{words.name}</Text>
        {words.tagline ? (
          <Text variant="meta" color="textMuted">
            {words.tagline}
          </Text>
        ) : null}
        <Text variant="meta" color="textDim">
          {[version, bundle.author].filter(Boolean).join(' · ')}
        </Text>
      </Box>
    </Row>
  );
}

function ReviewStep({
  installed,
  error,
  ...shown
}: Readonly<BundleProps & { installed: readonly AdminModule[]; error: string | null }>) {
  const t = useT();
  const { bundle } = shown;
  const consent = consentOf([{ ...bundle, official: false }], bundle.id, installed);
  return (
    <Box gap={20}>
      <BundleHead {...shown} />
      <Callout.Root icon="alert-triangle">
        <Callout.Title>{t('admin.moduleStore.importUnknown')}</Callout.Title>
        <Callout.Detail>{t('admin.moduleStore.importUnknownHint')}</Callout.Detail>
      </Callout.Root>
      <ConsentSummary {...consent} unofficial={0} />
      <ConsentPlaces rows={[bundle]} installed={installed} updating={consent.updating} />
      <Refused title={t('admin.modulesInstallFailed')} error={error} />
    </Box>
  );
}

function DoneStep({ bundle, words }: Readonly<BundleProps>) {
  const t = useT();
  return (
    <Box align="center" gap={14} py={12}>
      <ModuleIcon src={bundle.icon} size={84} radius="row" />
      <Row gap={8} align="center">
        <Icon name="circle-check-filled" size={20} color="success" />
        <Text variant="label">{t('admin.moduleStore.importDone', { name: words.name })}</Text>
      </Row>
    </Box>
  );
}

interface FooterProps {
  flow: ModuleImport;
  onClose: () => void;
  onOpen: () => void;
}

function Footer({ flow, onClose, onOpen }: Readonly<FooterProps>) {
  const t = useT();
  if (flow.stage === 'pick') {
    return <Dialog.Actions onCancel={onClose} cancelLabel={t('common.cancel')} />;
  }
  if (flow.stage === 'done') {
    return (
      <Dialog.Actions
        onCancel={onClose}
        cancelLabel={t('common.close')}
        onConfirm={onOpen}
        confirmLabel={t('admin.moduleStore.open')}
      />
    );
  }
  const updating = Boolean(flow.bundle?.installedVersion);
  return (
    <Dialog.Actions
      onCancel={onClose}
      cancelLabel={t('common.cancel')}
      onConfirm={flow.install}
      confirmLabel={t(updating ? 'admin.modulesUpdate' : 'admin.modulesInstall')}
      busy={flow.busy}
    />
  );
}

interface StepProps {
  flow: ModuleImport;
  installed: readonly AdminModule[];
}

function Step({ flow, installed }: Readonly<StepProps>) {
  const { stage, bundle, error } = flow;
  const words = useBundleWords(bundle);
  if (!bundle || !words) {
    return <PickStep {...flow} />;
  }
  return stage === 'done' ? (
    <DoneStep bundle={bundle} words={words} />
  ) : (
    <ReviewStep bundle={bundle} words={words} installed={installed} error={error} />
  );
}

/** The import of a `.kmod` from the operator's device: the file, dropped or
 *  picked, then what it is and what it may do before anything is installed,
 *  then the way to its page. */
export const ImportModuleModal = createCallable(({ call }) => {
  const t = useT();
  const { modules, refreshAll } = useModuleData();
  const { open } = useAdminPlatform();
  const flow = useModuleImport(refreshAll);
  const close = () => call.end();
  const openPage = () => {
    close();
    if (flow.bundle) {
      open({ to: '/admin/modules/$id', params: { id: flow.bundle.id } });
    }
  };
  return (
    <Dialog.Root open title={t('admin.moduleStore.importTitle')} onClose={close} width="md">
      <Dialog.Panel>
        <Step flow={flow} installed={modules ?? []} />
      </Dialog.Panel>
      <Dialog.Footer>
        <Footer flow={flow} onClose={close} onOpen={openPage} />
      </Dialog.Footer>
    </Dialog.Root>
  );
});
