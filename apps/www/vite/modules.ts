import type { Plugin } from 'vite';
import { Catalog } from '../src/lib/catalog.ts';
import { type SiteCatalog, toSiteCatalog } from '../src/lib/modules.ts';
import { fetchBody } from './fetch-body.ts';
import { siteDataPlugin } from './site-data.ts';

// The official module catalog, fetched once per build and compiled into the
// bundle as `virtual:kroma-modules`. The browser never requests it: the list is
// part of the prerendered HTML, so it renders without JS and costs no round
// trip. The price of that choice is staleness: the site shows the catalog as of
// its last deploy.

const CATALOG_URL = 'https://modules.kroma.tv/modules.json';

// The catalog is ~40 kB, most of it inline SVG icons. A response an order of
// magnitude larger is not the file we asked for, and the body is held in memory
// before it is parsed, so the ceiling is checked there rather than after.
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 15_000;

async function fetchCatalog(): Promise<SiteCatalog> {
  const body = await fetchBody(CATALOG_URL, { timeoutMs: TIMEOUT_MS, maxBytes: MAX_BYTES });

  const parsed = Catalog.safeParse(JSON.parse(body));
  if (!parsed.success) {
    throw new Error(`${CATALOG_URL} is not a catalog: ${parsed.error.message}`);
  }
  if (parsed.data.modules.length === 0) {
    throw new Error(`${CATALOG_URL} listed no modules`);
  }

  return toSiteCatalog(parsed.data);
}

/** Serves `virtual:kroma-modules`, the catalog the modules page is built from. */
export const modulesPlugin = (): Plugin =>
  siteDataPlugin<SiteCatalog>({
    name: 'kroma-modules',
    read: fetchCatalog,
    empty: { generatedAt: null, modules: [] },
    render: (catalog) => `export const catalog = ${JSON.stringify(catalog)};`,
    words: { missing: 'Module catalog unavailable', without: 'serving an empty list' },
  });
