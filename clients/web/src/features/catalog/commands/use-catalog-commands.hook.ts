import { useT } from '@kromatv/ui';
import { useHasGlyph } from '@kromatv/ui/kit';
import { CATALOG_NAV } from '#web/features/catalog/commands/catalog-nav';
import { useModuleNav } from '#web/modules/module-host-provider.component';
import { modulePageCommand } from '#web/modules/module-page-command';
import { useCommands } from '#web/shared/lib/commands/command-menu';
import { useKidsSession } from '#web/shared/lib/providers/use-kids-session.hook';

/** The catalogue's pages in the command menu, the same ones its sidebar draws. */
export function useCatalogCommands(): void {
  const t = useT();
  const modulePages = useModuleNav('library');
  const kids = useKidsSession();
  const drawn = useHasGlyph();

  useCommands(
    CATALOG_NAV.map(({ labelKey, icon, to }) => ({ label: t(labelKey), icon, to })),
    { group: t('nav.discover') },
  );

  useCommands(
    [
      { label: t('nav.myList'), icon: 'bookmark', to: '/my-list' },
      { label: t('nav.requests'), icon: 'inbox', cap: 'requests.create', to: '/requests' },
      ...modulePages.map((page) => modulePageCommand(page, drawn)),
    ],
    { group: t('nav.yourSpace') },
  );

  useCommands(
    [
      !kids && {
        label: t('nav.connectDevice'),
        icon: 'device-desktop',
        keywords: 'tv pair television appairer',
        to: '/connect',
      },
      { label: t('nav.inviteUser'), icon: 'user-plus', cap: 'users.manage', to: '/invite' },
      !kids && {
        label: t('releases.title'),
        icon: 'sparkles',
        keywords: 'changelog release notes',
        to: '/whats-new',
      },
      !kids && {
        label: t('about.title'),
        icon: 'info-circle',
        keywords: 'version licenses licences open source privacy',
        to: '/about',
      },
    ],
    { group: t('nav.more') },
  );
}
