import { type ModuleNav, resolveModuleIcon } from '@kromatv/module-sdk';
import type { CommandDef } from '#web/shared/lib/commands/command-menu';
import type { RoutePath } from '#web/shared/ui/navigation/route-link.component';

/** A module's nav entry as a row of the command menu. */
export function modulePageCommand({ label, icon, to }: ModuleNav): CommandDef {
  return { label, icon: resolveModuleIcon(icon), to: to as RoutePath };
}
