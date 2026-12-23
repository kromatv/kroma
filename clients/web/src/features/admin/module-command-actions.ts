import type { AdminModule } from '@kromatv/admin';
import type { Translate } from '@kromatv/i18n';
import type { CommandActionDef } from '#web/shared/lib/commands/command-menu';

type ModuleRun = (module: AdminModule) => () => Promise<void>;

export interface ModuleRuns {
  toggle: ModuleRun;
  restart: ModuleRun;
  uninstall: ModuleRun;
}

const CAP = 'settings.manage';

interface ActionContext {
  t: Translate;
  runs: ModuleRuns;
}

const toggleAction = (module: AdminModule, { t, runs }: ActionContext): CommandActionDef => ({
  label: t(module.enabled ? 'commands.turnOff' : 'commands.turnOn'),
  icon: module.enabled ? 'player-pause' : 'player-play',
  cap: CAP,
  run: runs.toggle(module),
});

const restartAction = (module: AdminModule, { t, runs }: ActionContext): CommandActionDef => ({
  label: t('admin.modulesRestart'),
  icon: 'refresh',
  cap: CAP,
  run: runs.restart(module),
});

const uninstallAction = (module: AdminModule, { t, runs }: ActionContext): CommandActionDef => ({
  label: t('admin.modulesUninstall'),
  icon: 'trash',
  tone: 'danger',
  cap: CAP,
  confirm: {
    title: t('admin.modulesUninstall'),
    message: t('admin.modulesUninstallMsg', { name: module.name }),
  },
  run: runs.uninstall(module),
});

/** What the command menu offers to do to `module`, likeliest first: a restart
 *  only where a process runs, and an uninstall only where it can be removed. */
export function moduleCommandActions(
  module: AdminModule,
  context: ActionContext,
): CommandActionDef[] {
  const { enabled, hasSidecar, removable } = module;
  return [
    toggleAction(module, context),
    ...(enabled && hasSidecar ? [restartAction(module, context)] : []),
    ...(removable ? [uninstallAction(module, context)] : []),
  ];
}
