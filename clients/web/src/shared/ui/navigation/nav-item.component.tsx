import { type IconName, Sidebar } from '@kromatv/ui/kit';
import { useMatchRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

interface NavItemProps {
  to: string;
  icon?: IconName;
  exact?: boolean;
  children: ReactNode;
}

/**
 * A sidebar row bound to a route: a real link, marked current while its page or
 * one under it is shown. `to` is a plain string because a module's page path
 * arrives at runtime from its manifest. A row inside a `<Sidebar.Submenu>`
 * goes without an `icon`.
 */
export function NavItem({ to, icon, exact = false, children }: Readonly<NavItemProps>) {
  const matchRoute = useMatchRoute();
  const current = matchRoute({ to, fuzzy: !exact }) !== false;
  return (
    <Sidebar.Item icon={icon} current={current} asChild>
      <RouteLink to={to} activeOptions={{ exact }}>
        {children}
      </RouteLink>
    </Sidebar.Item>
  );
}
