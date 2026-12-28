import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Project } from '@kromatv/i18n/model';
import { catalogLayout, readProject } from '@kromatv/i18n/vite';
import { z } from 'zod';
import type { CatalogSet } from './set.ts';

export const REPO = fileURLToPath(new URL('../../../', import.meta.url));

const CORE = 'packages/core/src/locales';
const MODULES = 'modules';

const MODULE_SOURCE = 'en';

function modulePolicy(app: Project): Project {
  return {
    source: MODULE_SOURCE,
    fallback: app.fallback,
    locales: { ...app.locales, [app.source]: { stage: 'stable' } },
  };
}

const MODULE_SDK = '@kromatv/module-sdk';

/**
 * A module's messages as a set, written in English under `dir`: one
 * `locales/<code>.json` per language, or one `locales/<code>/` folder per
 * language where it keeps them the way the app does. Its key declaration goes
 * beside its front end, where it has one, and augments `target`, the package
 * that front end imports `useT` from.
 */
export function moduleSet(
  name: string,
  dir: string,
  project: Project,
  target: string = MODULE_SDK,
): CatalogSet {
  const ui = join(dir, 'ui', 'src');
  const locales = join(dir, 'locales');
  return {
    name,
    dir: locales,
    layout: catalogLayout(locales),
    project,
    ...(existsSync(ui) ? { types: { path: join(ui, 'messages.d.ts'), target } } : {}),
  };
}

const SITE = 'apps/www';

const SiteSettings = z.object({ baseLocale: z.string(), locales: z.array(z.string()) });

// Paraglide builds the website from the locales its inlang settings list; any other file is a
// draft.
function siteSet(root: string, app: Project): CatalogSet | null {
  const settings = join(root, SITE, 'project.inlang', 'settings.json');
  if (!existsSync(settings)) {
    return null;
  }
  const { baseLocale, locales } = SiteSettings.parse(JSON.parse(readFileSync(settings, 'utf8')));
  const staged = modulePolicy(app).locales;
  return {
    name: 'www',
    dir: join(root, SITE, 'messages'),
    layout: 'flat',
    project: {
      source: baseLocale,
      fallback: app.fallback,
      locales: Object.fromEntries(
        locales.map((locale) => [locale, staged?.[locale] ?? { stage: 'beta' }]),
      ),
    },
  };
}

const BESIDE_THE_SITE = {
  plus: 'packages/plus/worker/mail/locales',
  status: 'apps/status/src/locales',
  open: 'apps/open/src/locales',
  demo: 'apps/demo/src/locales',
} as const;

function siteSets(root: string, site: CatalogSet): CatalogSet[] {
  const { layout, project } = site;
  const beside = Object.entries(BESIDE_THE_SITE)
    .map(([name, path]) => ({ name, dir: join(root, path), layout, project }))
    .filter(({ dir }) => existsSync(dir));
  return [...beside, site];
}

/** Every body of messages in this repository: the app's first, whose policy
 *  file the rest follow, then each module that ships any, then the letters of the
 *  licence service, the status page, the page of app links and the website. */
export function workspace(root: string = REPO): CatalogSet[] {
  const dir = join(root, CORE);
  const project = readProject(dir);
  const core: CatalogSet = { name: 'core', dir, layout: 'folder', project };
  const modules = join(root, MODULES);
  if (!existsSync(modules)) {
    return [core];
  }
  const policy = modulePolicy(project);
  const sets = readdirSync(modules, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(modules, entry.name, 'locales')))
    .map((entry) => moduleSet(entry.name, join(modules, entry.name), policy))
    .sort((a, b) => a.name.localeCompare(b.name));
  const site = siteSet(root, project);
  return [core, ...sets, ...(site ? siteSets(root, site) : [])];
}
