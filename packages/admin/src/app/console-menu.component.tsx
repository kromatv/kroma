import { hasPermission } from '@kromatv/client/accounts';
import type { Translate } from '@kromatv/i18n';
import type { ReactElement } from 'react';
import {
  type ModuleNav,
  resolveModuleIcon,
  useAdminHost,
  useVisibleModuleNav,
} from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  type IconName,
  IconWell,
  ListRow,
  Section,
  useHasGlyph,
  useShownWhileCurrent,
} from '@kromatv/ui/kit';
import { ADMIN_HOME, type AdminNavItem, adminNavSections } from '#admin/app/admin-nav';
import {
  AdminLink,
  type AdminTarget,
  useAdminPlatform,
} from '#admin/shared/platform/admin-platform';
import { modulePageTarget } from '#admin/shared/platform/admin-target';

interface MenuRowProps {
  target: AdminTarget;
  exact?: boolean;
  icon: IconName;
  label: string;
  chevron: boolean;
}

function MenuLink({
  target,
  icon,
  label,
  chevron,
  current,
}: Readonly<Omit<MenuRowProps, 'exact'> & { current: boolean }>) {
  const anchor = useShownWhileCurrent({ current });
  return (
    <AdminLink {...target}>
      <ListRow.Root ref={anchor} chevron={chevron} current={current ? 'page' : undefined}>
        <ListRow.Leading>
          <IconWell name={icon} size="sm" tone="accent" />
        </ListRow.Leading>
        <ListRow.Label>{label}</ListRow.Label>
      </ListRow.Root>
    </AdminLink>
  );
}

function MenuRow({ exact, ...row }: Readonly<MenuRowProps>) {
  const { Current } = useAdminPlatform();
  return (
    <Current link={{ ...row.target, exact }}>
      {(current) => <MenuLink {...row} current={current} />}
    </Current>
  );
}

interface MenuGroupProps {
  items: readonly AdminNavItem[];
  modules: readonly ModuleNav[];
  chevron: boolean;
}

interface MenuRows extends MenuGroupProps {
  drawn: (name: string) => name is IconName;
}

function menuRows({ items, modules, chevron, drawn }: MenuRows, t: Translate): ReactElement[] {
  return [
    ...items.map((item) => (
      <MenuRow
        key={item.to}
        target={{ to: item.to }}
        exact={item.exact}
        icon={item.icon}
        label={t(item.labelKey)}
        chevron={chevron}
      />
    )),
    ...modules.map((page) => (
      <MenuRow
        key={`${page.moduleId}:${page.to}`}
        target={modulePageTarget(page)}
        icon={resolveModuleIcon(page.icon, drawn)}
        label={page.label}
        chevron={chevron}
      />
    )),
  ];
}

function MenuGroup(group: Readonly<MenuGroupProps>) {
  const t = useT();
  const drawn = useHasGlyph();
  return <ListRow.Group>{menuRows({ ...group, drawn }, t)}</ListRow.Group>;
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

function useMenuSections() {
  const { user } = useAdminHost();
  const pages = useVisibleModuleNav(user);
  return adminNavSections(pages, (cap) => !cap || (!!user && hasPermission(user, cap)));
}

/** Every console page the viewer may open, the dashboard first and then each
 *  group under its heading with the module pages that join it, and last the
 *  module pages no group takes, the page being shown marked as current: the
 *  console's index on a phone, its sidebar where there is room for one. A
 *  sidebar, whose pages open beside it, draws no `chevron`. */
export function ConsoleMenu({ chevron = true }: Readonly<{ chevron?: boolean }>) {
  const t = useT();
  const { sections, orphans } = useMenuSections();
  return (
    <Box gap={28}>
      <MenuGroup items={[ADMIN_HOME]} modules={[]} chevron={chevron} />
      {sections.map((section) => (
        <MenuSection
          key={section.labelKey}
          title={t(section.labelKey)}
          items={section.items}
          modules={section.modules}
          chevron={chevron}
        />
      ))}
      {orphans.length > 0 ? (
        <MenuSection
          title={t('admin.groupModulePages')}
          items={[]}
          modules={orphans}
          chevron={chevron}
        />
      ) : null}
    </Box>
  );
}
