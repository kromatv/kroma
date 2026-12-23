import { type ModuleNav, resolveModuleIcon } from '@kromatv/module-sdk';
import type { IconName } from '@kromatv/ui/kit';
import type { CommandDef } from '#web/shared/lib/commands/command-menu';
import type { RoutePath } from '#web/shared/ui/navigation/route-link.component';

/** A module's nav entry as a row of the command menu, with its icon if `drawn`
 *  takes it. */
export function modulePageCommand(
  { label, icon, to }: ModuleNav,
  drawn: (name: string) => name is IconName,
): CommandDef {
  return { label, icon: resolveModuleIcon(icon, drawn), to: to as RoutePath };
}
