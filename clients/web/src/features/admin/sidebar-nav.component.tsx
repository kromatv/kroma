import { hasPermission } from '@kromatv/client/accounts';
import type { ModuleNav } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Badge, Sidebar } from '@kromatv/ui/kit';
import { useMatchRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { ADMIN_HOME, type AdminNavSection, adminNavSections } from '#web/features/admin/admin-nav';
import { usePoll } from '#web/features/admin/hooks';
import { useModuleNavAll } from '#web/modules/module-host-provider.component';
import { useAuth } from '#web/shared/lib/auth';
import { NavItem } from '#web/shared/ui/nav-item.component';

const UPDATES = '/admin/updates';

function useHeld(paths: readonly string[]) {
  const matchRoute = useMatchRoute();
  const holds = paths.some((to) => matchRoute({ to, fuzzy: true }) !== false);
  const [state, setState] = useState({ open: holds, holds });
  if (state.holds !== holds) {
    setState({ open: state.open || holds, holds });
  }
  const setOpen = (open: boolean) => setState({ open, holds });
  return { holds, open: state.open, setOpen };
}

function ModulePages({ pages }: Readonly<{ pages: readonly ModuleNav[] }>) {
  return pages.map((page) => (
    <NavItem key={`${page.moduleId}:${page.to}`} to={page.to}>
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
  const paths = [...section.items, ...section.modules].map((entry) => entry.to);
  const { holds, open, setOpen } = useHeld(paths);
  const fresh = updates && paths.includes(UPDATES);
  const badge = <Badge tone="4K">{t('admin.updatesNew')}</Badge>;
  return (
    <Sidebar.Submenu icon={section.icon} current={holds} expanded={open} onExpandedChange={setOpen}>
      <Sidebar.Label>{t(section.labelKey)}</Sidebar.Label>
      {fresh && !open ? <Sidebar.Trailing>{badge}</Sidebar.Trailing> : null}
      {section.items.map((item) => (
        <NavItem key={item.to} to={item.to} exact={item.exact}>
          <Sidebar.Label>{t(item.labelKey)}</Sidebar.Label>
          {fresh && item.to === UPDATES ? <Sidebar.Trailing>{badge}</Sidebar.Trailing> : null}
        </NavItem>
      ))}
      <ModulePages pages={section.modules} />
    </Sidebar.Submenu>
  );
}

function Orphans({ pages }: Readonly<{ pages: readonly ModuleNav[] }>) {
  const t = useT();
  const { holds, open, setOpen } = useHeld(pages.map((page) => page.to));
  if (pages.length === 0) {
    return null;
  }
  return (
    <Sidebar.Submenu icon="puzzle" current={holds} expanded={open} onExpandedChange={setOpen}>
      <Sidebar.Label>{t('admin.groupModulePages')}</Sidebar.Label>
      <ModulePages pages={pages} />
    </Sidebar.Submenu>
  );
}

/** The console's pages for this viewer: the dashboard, then one row per group
 *  that opens its pages under it, open by itself while one of them is shown. */
export function AdminSidebarNav() {
  const t = useT();
  const { user, client } = useAuth();
  const { data: updates } = usePoll(['admin', 'updates'], () => client.admin.updates(), 60_000);
  const { sections, orphans } = adminNavSections(
    useModuleNavAll(),
    (cap) => !cap || (!!user && hasPermission(user, cap)),
  );
  return (
    <Sidebar.Group>
      <NavItem to={ADMIN_HOME.to} exact icon={ADMIN_HOME.icon}>
        {t(ADMIN_HOME.labelKey)}
      </NavItem>
      {sections.map((section) => (
        <Section key={section.labelKey} section={section} updates={!!updates?.available} />
      ))}
      <Orphans pages={orphans} />
    </Sidebar.Group>
  );
}
