import { useAdminHost, useVisibleModuleNav } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Button, Dialog, Row, Switch, Text } from '@kromatv/ui/kit';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import type { ModuleToggle } from '#admin/features/modules/module-data.hook';
import type { KnownModule } from '#admin/features/modules/module-relations';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { modulePageTarget } from '#admin/shared/platform/admin-target';

interface UninstallDialogProps {
  name: string;
  dependents: string[] | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** The ask before an uninstall: the plain one, or the one that removes it
 *  anyway once the server has named the modules that still depend on it. */
export function UninstallDialog({
  name,
  dependents,
  busy,
  onCancel,
  onConfirm,
}: Readonly<UninstallDialogProps>) {
  const t = useT();
  const text = dependents
    ? t('admin.modulesUninstallDependentsMsg', { list: dependents.join(', '), name })
    : t('admin.modulesUninstallMsg', { name });
  return (
    <Dialog.Root
      open
      width="sm"
      title={t('admin.moduleStore.uninstallTitle', { name })}
      onClose={onCancel}
    >
      <Dialog.Panel>
        <Text variant="body" color={dependents ? 'danger' : 'textMuted'}>
          {text}
        </Text>
      </Dialog.Panel>
      <Dialog.Footer>
        <Dialog.Actions
          onCancel={onCancel}
          cancelLabel={t('common.cancel')}
          onConfirm={onConfirm}
          confirmLabel={t(dependents ? 'admin.modulesUninstallForce' : 'admin.modulesUninstall')}
          destructive
          busy={busy}
        />
      </Dialog.Footer>
    </Dialog.Root>
  );
}

interface EnableSwitchProps {
  module: AdminModule;
  name: string;
  toggler: ModuleToggle;
}

function EnableSwitch({ module, name, toggler }: Readonly<EnableSwitchProps>) {
  const t = useT();
  return (
    <Row gap={8} align="center">
      <Switch
        checked={module.enabled}
        onCheckedChange={toggler.busy ? undefined : (v) => void toggler.toggle(v)}
        label={name}
      />
      <Text variant="meta" color="white">
        {module.enabled ? t('admin.modulesEnabled') : t('admin.modulesDisabled')}
      </Text>
    </Row>
  );
}

function useOpenPage(module: KnownModule): (() => void) | null {
  const { open } = useAdminPlatform();
  const { user } = useAdminHost();
  const page = useVisibleModuleNav(user).find((nav) => nav.moduleId === module.id);
  return page && module.installed?.enabled ? () => open(modulePageTarget(page)) : null;
}

interface MainActionProps {
  module: KnownModule;
  update: boolean;
  onInstall: () => void;
}

function MainAction({ module, update, onInstall }: Readonly<MainActionProps>) {
  const t = useT();
  const openPage = useOpenPage(module);
  if (update) {
    return <Button variant="primary" label={t('admin.modulesUpdate')} onPress={onInstall} />;
  }
  if (module.installed) {
    return openPage ? (
      <Button variant="primary" label={t('admin.moduleStore.open')} onPress={openPage} />
    ) : null;
  }
  return module.entry?.compatible ? (
    <Button variant="primary" label={t('admin.modulesInstall')} onPress={onInstall} />
  ) : null;
}

interface ModuleActionsProps extends MainActionProps {
  name: string;
  toggler: ModuleToggle;
  onUninstall: () => void;
}

/** What the page can do to this module: update it, open the page it brings or
 *  install it, and once the server holds it, switch it and remove it. */
export function ModuleActions({
  name,
  toggler,
  onUninstall,
  ...main
}: Readonly<ModuleActionsProps>) {
  const t = useT();
  const { installed } = main.module;
  return (
    <Row wrap align="center" gapX={16} gapY={12}>
      <MainAction {...main} />
      {installed?.removable ? (
        <Button variant="scrim" label={t('admin.modulesUninstall')} onPress={onUninstall} />
      ) : null}
      {installed ? <EnableSwitch module={installed} name={name} toggler={toggler} /> : null}
    </Row>
  );
}
