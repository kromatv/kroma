import type { AdminModule } from '@kromatv/admin';
import { type ModuleNav, moduleIconUrl } from '@kromatv/module-sdk';
import type { useT } from '@kromatv/ui';
import type { IconName } from '@kromatv/ui/kit';
import { modulePageCommand } from '#web/modules/module-page-command';
import type { CommandActionDef, CommandDef } from '#web/shared/lib/commands/command-menu';
import { apiBase } from '#web/shared/lib/connection/api';

/** What a row about a module is drawn from. `typing` is whether something is searched,
 *  and `drawn` whether the kit has an icon by that name. */
export interface ModuleRows {
  t: ReturnType<typeof useT>;
  modules: readonly AdminModule[];
  actionsOf: (module: AdminModule) => CommandActionDef[];
  typing: boolean;
  drawn: (name: string) => name is IconName;
}

function moduleStatus({ enabled, hasSidecar, running, unmet }: AdminModule) {
  if (!enabled) {
    return { key: 'admin.modulesDisabled', tone: 'neutral' } as const;
  }
  if (hasSidecar && !running) {
    return { key: 'admin.modulesNotRunning', tone: 'danger' } as const;
  }
  if (unmet?.length) {
    return { key: 'admin.modulesUnmet', tone: 'warning' } as const;
  }
  return { key: 'admin.modulesEnabled', tone: 'success' } as const;
}

function moduleFace(module: AdminModule, label: string, t: ModuleRows['t']) {
  const { key, tone } = moduleStatus(module);
  const kind = label === module.name ? t('commands.moduleKind') : module.name;
  return {
    subtitle: `${kind} · v${module.version}`,
    image: moduleIconUrl(module.id, apiBase()),
    imageShape: 'tile',
    keywords: [module.id, module.description, t(key)].filter(Boolean).join(' '),
    status: { label: t(key), tone },
  } as const;
}

const settingsOf = (id: string) =>
  ({ cap: 'settings.manage', to: '/admin/modules/$id', params: { id } }) as const;

/** A module's own page, under `group`, with what can be done to the module. */
export function modulePageRow(page: ModuleNav, group: string, rows: ModuleRows): CommandDef {
  const { t, modules, actionsOf, typing, drawn } = rows;
  const row = { ...modulePageCommand(page, drawn), group };
  const module = modules.find(({ id }) => id === page.moduleId);
  if (!module) {
    return { ...row, actions: [] };
  }
  return {
    ...row,
    ...(typing ? moduleFace(module, page.label, t) : {}),
    actions: [
      { label: t('commands.moduleSettings'), icon: 'settings', ...settingsOf(module.id) },
      ...actionsOf(module),
    ],
  };
}

function pagelessRow(module: AdminModule, { t, actionsOf }: ModuleRows): CommandDef {
  return {
    id: `module:${module.id}`,
    label: module.name,
    group: t('admin.navModules'),
    icon: 'puzzle',
    ...moduleFace(module, module.name, t),
    primaryLabel: t('commands.moduleSettings'),
    ...settingsOf(module.id),
    actions: actionsOf(module),
  };
}

/** The modules none of `pages` belongs to, once something is typed. */
export function pagelessModuleRows(pages: readonly ModuleNav[], rows: ModuleRows): CommandDef[] {
  const withPage = new Set(pages.map((page) => page.moduleId));
  return rows.typing
    ? rows.modules.filter(({ id }) => !withPage.has(id)).map((module) => pagelessRow(module, rows))
    : [];
}
