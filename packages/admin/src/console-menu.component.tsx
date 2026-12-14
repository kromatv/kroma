import { hasPermission } from '@kromatv/client/accounts';
import {
  type ModuleNav,
  resolveModuleIcon,
  useAdminHost,
  useVisibleModuleNav,
} from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, type IconName, ListRow, Section } from '@kromatv/ui/kit';
import { ADMIN_HOME, type AdminNavItem, adminNavSections } from '#admin/admin-nav';
import { AdminLink, type AdminTarget } from '#admin/admin-platform';
import { modulePageTarget } from '#admin/admin-target';

interface MenuRowProps {
  target: AdminTarget;
  icon: IconName;
  label: string;
}

function MenuRow({ target, icon, label }: Readonly<MenuRowProps>) {
  return (
    <AdminLink {...target}>
      <ListRow.Root icon={icon}>
        <ListRow.Label>{label}</ListRow.Label>
      </ListRow.Root>
    </AdminLink>
  );
}

interface MenuGroupProps {
  items: readonly AdminNavItem[];
  modules: readonly ModuleNav[];
}

function MenuGroup({ items, modules }: Readonly<MenuGroupProps>) {
  const t = useT();
  return (
    <ListRow.Group>
      {items.map((item) => (
        <MenuRow key={item.to} target={{ to: item.to }} icon={item.icon} label={t(item.labelKey)} />
      ))}
      {modules.map((page) => (
        <MenuRow
          key={`${page.moduleId}:${page.to}`}
          target={modulePageTarget(page)}
          icon={resolveModuleIcon(page.icon)}
          label={page.label}
        />
      ))}
    </ListRow.Group>
  );
}

function MenuSection({ title, ...group }: Readonly<MenuGroupProps & { title: string }>) {
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{title}</Section.Title>
      </Section.Header>
      <MenuGroup {...group} />
    </Section.Root>
  );
}

/** Every console page the viewer may open, the dashboard first and then each
 *  group under its heading with the module pages that join it, and last the
 *  module pages no group takes: the console's index on a shell with no
 *  sidebar. */
export function ConsoleMenu() {
  const t = useT();
  const { user } = useAdminHost();
  const pages = useVisibleModuleNav(user);
  const { sections, orphans } = adminNavSections(
    pages,
    (cap) => !cap || (!!user && hasPermission(user, cap)),
  );
  return (
    <Box gap={28}>
      <MenuGroup items={[ADMIN_HOME]} modules={[]} />
      {sections.map((section) => (
        <MenuSection
          key={section.labelKey}
          title={t(section.labelKey)}
          items={section.items}
          modules={section.modules}
        />
      ))}
      {orphans.length > 0 ? (
        <MenuSection title={t('admin.groupModulePages')} items={[]} modules={orphans} />
      ) : null}
    </Box>
  );
}
