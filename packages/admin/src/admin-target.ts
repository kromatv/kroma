import type { AdminTarget } from '#admin/admin-platform';

/** The address of a target as a browser writes it: the path with its `$`
 *  segments filled in, then the query of every value that is set. `to` may be
 *  any path written the same way, such as a shell's own screen. */
export function targetHref({
  to,
  params,
  search,
}: Readonly<Omit<AdminTarget, 'to'> & { to: string }>): string {
  const path = to.replaceAll(/\$(\w+)/g, (_, name: string) =>
    encodeURIComponent(params?.[name] ?? ''),
  );
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search ?? {})) {
    if (value !== null && value !== undefined) {
      query.set(key, String(value));
    }
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}
