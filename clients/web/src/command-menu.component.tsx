import { useAccountCommands } from '#web/features/accounts/use-account-commands.hook';
import { usePreferenceCommands } from '#web/features/accounts/use-preference-commands.hook';
import { useAdminCommands } from '#web/features/admin/use-admin-commands.hook';
import { useCatalogCommands } from '#web/features/catalog/commands/use-catalog-commands.hook';
import { useLibrarySearchCommands } from '#web/features/catalog/commands/use-library-search-commands.hook';
import { CommandPalette } from '#web/shared/ui/commands/command-palette.component';

/** The menu with what every feature offers, in the order it is listed. Lives apart
 *  from the entry, so those rows and the catalogs they name load only when wanted. */
export function CommandMenu() {
  useCatalogCommands();
  useAccountCommands();
  usePreferenceCommands();
  useAdminCommands();
  useLibrarySearchCommands();
  return <CommandPalette />;
}
