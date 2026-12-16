import type { StoreModule } from '@kromatv/client/modules';
import { useT } from '@kromatv/ui';
import { Box, Button, Dialog, Row, Switch, Text } from '@kromatv/ui/kit';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import type { ModuleToggle } from '#admin/features/modules/module-data.hook';

function ConfirmStrip({
  text,
  danger,
  confirmLabel,
  busy,
  onCancel,
  onConfirm,
}: Readonly<{
  text: string;
  danger: boolean;
  confirmLabel: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}>) {
  const t = useT();
  return (
    <Box gap={12}>
      <Text variant="meta" color={danger ? 'danger' : 'textMuted'}>
        {text}
      </Text>
      <Dialog.Actions
        onCancel={onCancel}
        cancelLabel={t('common.cancel')}
        onConfirm={onConfirm}
        confirmLabel={confirmLabel}
        destructive
        busy={busy}
      />
    </Box>
  );
}

/** The ask before an uninstall: the plain one, or the one that removes it
 * anyway once the server has named the modules that still depend on it. */
export function UninstallConfirm({
  name,
  dependents,
  busy,
  onCancel,
  onConfirm,
}: Readonly<{
  name: string;
  dependents: string[] | null;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}>) {
  const t = useT();
  if (dependents) {
    return (
      <ConfirmStrip
        text={t('admin.modulesUninstallDependentsMsg', { list: dependents.join(', '), name })}
        danger
        confirmLabel={t('admin.modulesUninstallForce')}
        busy={busy}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    );
  }
  return (
    <ConfirmStrip
      text={t('admin.modulesUninstallMsg', { name })}
      danger={false}
      confirmLabel={t('admin.modulesUninstall')}
      busy={busy}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

function EnableSwitch({
  module,
  name,
  toggler,
}: Readonly<{ module: AdminModule; name: string; toggler: ModuleToggle }>) {
  const t = useT();
  return (
    <Row gap={8}>
      <Switch
        checked={module.enabled}
        onCheckedChange={toggler.busy ? undefined : (v) => void toggler.toggle(v)}
        label={name}
      />
      <Text variant="meta" color="textDim">
        {module.enabled ? t('admin.modulesEnabled') : t('admin.modulesDisabled')}
      </Text>
    </Row>
  );
}

function InstallButton({
  installed,
  entry,
  update,
  onInstall,
}: Readonly<{
  installed: AdminModule | undefined;
  entry: StoreModule | undefined;
  update: boolean;
  onInstall: () => void;
}>) {
  const t = useT();
  if (update) {
    return (
      <Button variant="primary" size="sm" label={t('admin.modulesUpdate')} onPress={onInstall} />
    );
  }
  if (installed || !entry?.compatible) {
    return null;
  }
  return (
    <Button variant="primary" size="sm" label={t('admin.modulesInstall')} onPress={onInstall} />
  );
}

interface ModuleActionsProps {
  installed: AdminModule | undefined;
  entry: StoreModule | undefined;
  name: string;
  update: boolean;
  toggler: ModuleToggle;
  onUninstall: () => void;
  onInstall: () => void;
}

/** What the page can do to this module, as the header's action row. */
export function ModuleActions({
  installed,
  name,
  toggler,
  onUninstall,
  ...offer
}: Readonly<ModuleActionsProps>) {
  const t = useT();
  return (
    <Row wrap align="center" gap={12}>
      {installed ? <EnableSwitch module={installed} name={name} toggler={toggler} /> : null}
      {installed?.removable ? (
        <Button
          variant="ghost"
          size="sm"
          label={t('admin.modulesUninstall')}
          onPress={onUninstall}
        />
      ) : null}
      <InstallButton installed={installed} {...offer} />
    </Row>
  );
}
