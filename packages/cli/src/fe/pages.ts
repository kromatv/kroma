import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pageHref } from '@kromatv/module-sdk/page-href';
import { REMOTE_ENTRY, SHARED_GLOBAL } from '@kromatv/module-sdk/shared';
import { z } from 'zod';

const Built = z.object({
  default: z.object({
    pages: z
      .array(z.object({ path: z.string(), nav: z.object({ section: z.string() }).optional() }))
      .default([]),
  }),
});

type Read = (key: string | symbol) => unknown;

const reading = (read: Read) => new Proxy({}, { get: (_target, key) => read(key) });

/** Stands in for a library the host provides: whatever a frontend reads,
 *  calls or constructs on it while it loads is this again. */
const anything: object = new Proxy(function provided() {}, {
  get: (_target, key) => (key === Symbol.toPrimitive ? () => '' : anything),
  apply: () => anything,
  construct: () => anything,
});

const SDK = reading((key) =>
  key === 'defineModule' ? (...given: unknown[]) => given.at(-1) : anything,
);

const HOST = reading((key) => (key === '@kromatv/module-sdk' ? SDK : anything));

async function load(entry: string): Promise<unknown> {
  Reflect.set(globalThis, SHARED_GLOBAL, HOST);
  try {
    return await import(pathToFileURL(entry).href);
  } finally {
    Reflect.deleteProperty(globalThis, SHARED_GLOBAL);
  }
}

/** Where the pages with a link in the app's navigation live, read off the
 *  frontend built into `feDir` by loading it against a stand-in for the host.
 *  Empty for a frontend with no such page, or one that does not load so. */
export async function builtPages(feDir: string): Promise<string[]> {
  try {
    const { pages } = Built.parse(await load(join(feDir, REMOTE_ENTRY))).default;
    return pages.flatMap(({ path, nav }) => (nav ? [pageHref(nav.section, path)] : []));
  } catch {
    return [];
  }
}
