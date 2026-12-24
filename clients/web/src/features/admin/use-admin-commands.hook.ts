import { ADMIN_HOME, adminNavSections } from '@kromatv/admin';
import { hasPermission } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { useHasGlyph } from '@kromatv/ui/kit';
import { isAnyAdmin } from '#web/features/admin/hooks';
import {
  type ModuleRows,
  modulePageRow,
  pagelessModuleRows,
} from '#web/features/admin/module-command-rows';
import { useModuleActions } from '#web/features/admin/use-module-actions.hook';
import { useUpkeepCommands } from '#web/features/admin/use-upkeep-commands.hook';
import { useModuleNavAll } from '#web/modules/module-host-provider.component';
import {
  type CommandDef,
  useCommandQuery,
  useCommands,
} from '#web/shared/lib/commands/command-menu';
import { useAuth } from '#web/shared/lib/providers/auth';

function useConsolePages(): CommandDef[] {
  const t = useT();
  const { user } = useAuth();
  const moduleNav = useModuleNavAll();
  const typing = useCommandQuery().trim().length > 0;
  const rows: ModuleRows = { ...useModuleActions(), t, typing, drawn: useHasGlyph() };
  const { sections, orphans } = adminNavSections(
    moduleNav,
    (cap) => !cap || (!!user && hasPermission(user, cap)),
  );

  const inSections = sections.flatMap(({ labelKey, items, modules }) => {
    const group = t(labelKey);
    return [
      ...items.map(({ labelKey: label, icon, keywords, to }) => ({
        label: t(label),
        group,
        icon,
        keywords,
        to,
      })),
      ...modules.map((page) => modulePageRow(page, group, rows)),
    ];
  });
  return [
    ...inSections,
    ...orphans.map((page) => modulePageRow(page, t('admin.groupModulePages'), rows)),
    ...pagelessModuleRows(moduleNav, rows),
  ];
}

/** The console in the command menu: exactly what its sidebar offers this viewer, so a
 *  page added there needs nothing here, and what can be done from anywhere. `/admin`
 *  turns away anyone who is no admin, so a page's own capability is not enough. A
 *  module's page carries what can be done to the module, and once something is typed it
 *  is drawn as a result, with the module's icon, version and status. A module with no such
 *  page is then findable the same way, turned off or not, and it opens on its settings. */
export function useAdminCommands(): void {
  const t = useT();
  const { user } = useAuth();
  const home: CommandDef = {
    label: t(ADMIN_HOME.labelKey),
    group: t('admin.groupManagement'),
    icon: ADMIN_HOME.icon,
    to: ADMIN_HOME.to,
  };
  const commands = [home, ...useConsolePages(), ...useUpkeepCommands()];
  useCommands(isAnyAdmin(user) ? commands : []);
}
