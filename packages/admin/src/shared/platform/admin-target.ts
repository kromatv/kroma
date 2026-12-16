import type { ModuleNav } from '@kromatv/module-sdk';
import type { AdminTarget } from '#admin/shared/platform/admin-platform';

const ADMIN_PREFIX = '/admin/';
const SPLAT = '_splat';

function splatPath(path = ''): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

function filledPath(to: string, params: AdminTarget['params']): string {
  return to.replaceAll(/\$(\w*)/g, (_, name: string) =>
    name ? encodeURIComponent(params?.[name] ?? '') : splatPath(params?.[SPLAT]),
  );
}

function queryOf(search: AdminTarget['search']): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search ?? {})) {
    if (value !== null && value !== undefined) {
      query.set(key, String(value));
    }
  }
  return query.toString();
}

/** The address of a target as a browser writes it: the path with its `$`
 *  segments filled in, a bare `$` taking the `_splat` param whole, then the
 *  query of every value that is set. `to` may be any path written the same
 *  way, such as a shell's own screen. */
export function targetHref({
  to,
  params,
  search,
}: Readonly<Omit<AdminTarget, 'to'> & { to: string }>): string {
  const path = filledPath(to, params);
  const text = queryOf(search);
  return text ? `${path}?${text}` : path;
}

/** The target of a module's page: the console's mount for a page under
 *  `/admin/`, the app's for any other. */
export function modulePageTarget({ to }: Pick<ModuleNav, 'to'>): AdminTarget {
  if (to.startsWith(ADMIN_PREFIX)) {
    return { to: '/admin/$', params: { _splat: to.slice(ADMIN_PREFIX.length) } };
  }
  return { to: '/$', params: { _splat: to.replace(/^\/+/, '') } };
}

/** Whether the page at `path` is the one `href` names or, unless `exact`, a
 *  page under it. Both are paths with no query. */
export function pathShows(
  path: string,
  { href, exact = false }: Readonly<{ href: string; exact?: boolean }>,
): boolean {
  return path === href || (!exact && path.startsWith(`${href}/`));
}
