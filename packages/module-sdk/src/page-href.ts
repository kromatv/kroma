const ADMIN_SECTIONS = new Set([
  'management',
  'media',
  'acquisition',
  'system',
  'maintenance',
  'admin',
]);

/** The absolute URL a module page lives at: admin sections under `/admin/<path>`,
 *  everything else under `/<path>`. The single source of truth, so the route and
 *  the nav link cannot drift. */
export function pageHref(section: string, path: string): string {
  const clean = path.replace(/^\/+/, '');
  return ADMIN_SECTIONS.has(section) ? `/admin/${clean}` : `/${clean}`;
}
