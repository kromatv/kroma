import type { ComponentProps } from 'react';
import { AdminLink } from '#admin/admin-platform';
import { usePerfNav } from '#admin/performance-nav';
import { opening, type PerfSearch } from '#admin/performance-tabs';

interface PerfLinkProps {
  open: PerfSearch;
  children: ComponentProps<typeof AdminLink>['children'];
}

/** Makes its one child control open `open`'s drawer over the one already
 *  open, keeping the Performance page where it is: a link the browser follows
 *  on the web, a press that changes the page in an app. */
export function PerfLink({ open, children }: Readonly<PerfLinkProps>) {
  const { search, go } = usePerfNav();
  const next = opening(search, open);
  return (
    <AdminLink to="/admin/performance" search={{ ...next }} onOpen={() => go(next)}>
      {children}
    </AdminLink>
  );
}
