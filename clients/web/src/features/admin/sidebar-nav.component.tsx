import { hasPermission } from '@kromatv/client/accounts';
import { type ModuleNav, resolveModuleIcon } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Badge, Sidebar, useHasGlyph } from '@kromatv/ui/kit';
import { ADMIN_HOME, type AdminNavSection, adminNavSections } from '@kromatv/admin';
import { usePoll } from '#web/features/admin/hooks';
import { useModuleNavAll } from '#web/modules/module-host-provider.component';
import { useAuth } from '#web/shared/lib/providers/auth';
import { NavItem } from '#web/shared/ui/navigation/nav-item.component';

const UPDATES = '/admin/updates';

function ModulePages({ pages }: Readonly<{ pages: readonly ModuleNav[] }>) {
  const drawn = useHasGlyph();
  return pages.map((page) => (
    <NavItem
      key={`${page.moduleId}:${page.to}`}
      to={page.to}
      icon={resolveModuleIcon(page.icon, drawn)}
    >
      {page.label}
    </NavItem>
  ));
}

interface SectionProps {
  section: AdminNavSection;
  updates: boolean;
}

function Section({ section, updates }: Readonly<SectionProps>) {
  const t = useT();
  return (
    <Sidebar.Group>
      <Sidebar.GroupLabel>{t(section.labelKey)}</Sidebar.GroupLabel>
      {section.items.map((item) => (
        <NavItem key={item.to} to={item.to} exact={item.exact} icon={item.icon}>
          <Sidebar.Label>{t(item.labelKey)}</Sidebar.Label>
          {updates && item.to === UPDATES ? (
            <Sidebar.Trailing>
              <Badge tone="4K">{t('admin.updatesNew')}</Badge>
            </Sidebar.Trailing>
          ) : null}
        </NavItem>
      ))}
      <ModulePages pages={section.modules} />
    </Sidebar.Group>
  );
}

function Orphans({ pages }: Readonly<{ pages: readonly ModuleNav[] }>) {
  const t = useT();
  if (pages.length === 0) {
    return null;
  }
  return (
    <Sidebar.Group>
      <Sidebar.GroupLabel>{t('admin.groupModulePages')}</Sidebar.GroupLabel>
      <ModulePages pages={pages} />
    </Sidebar.Group>
  );
}

/** The console's pages for this viewer, every one in sight: the dashboard,
 *  then each group under its heading, its pages listed in full. */
export function AdminSidebarNav() {
  const t = useT();
  const { user, client } = useAuth();
  const { data: updates } = usePoll(['admin', 'updates'], () => client.admin.updates(), 60_000);
  const { sections, orphans } = adminNavSections(
    useModuleNavAll(),
    (cap) => !cap || (!!user && hasPermission(user, cap)),
  );
  return (
    <>
      <Sidebar.Group>
        <NavItem to={ADMIN_HOME.to} exact icon={ADMIN_HOME.icon}>
          {t(ADMIN_HOME.labelKey)}
        </NavItem>
      </Sidebar.Group>
      {sections.map((section) => (
        <Section key={section.labelKey} section={section} updates={!!updates?.available} />
      ))}
      <Orphans pages={orphans} />
    </>
  );
}
