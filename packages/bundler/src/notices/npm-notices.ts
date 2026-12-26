import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { z } from 'zod';
import { licenseTexts, type Notice } from './notices.ts';

const Manifest = z.object({
  name: z.string().nonempty(),
  version: z.string().nonempty(),
  license: z
    .union([z.string(), z.object({ type: z.string() }).transform(({ type }) => type)])
    .optional(),
  repository: z
    .union([z.string(), z.object({ url: z.string() }).transform(({ url }) => url)])
    .optional(),
  homepage: z.string().optional(),
});

const NODE_MODULES = '/node_modules/';

const manifestIn = (dir: string) =>
  Manifest.parse(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')));

function named(dir: string): boolean {
  try {
    return manifestIn(dir).name.length > 0;
  } catch {
    return false;
  }
}

/**
 * The installed package a bundled module belongs to: the nearest folder above
 * it whose package.json names a package, inside node_modules. Null for this
 * repository's own source and for virtual modules.
 */
export function packageRoot(moduleId: string, isPackage = named): string | null {
  const file = moduleId.replace(/\?.*/s, '').replaceAll('\\', '/');
  let dir = file.startsWith('\0') ? '' : posix.dirname(file);
  while (dir.includes(NODE_MODULES) && !isPackage(dir)) {
    dir = posix.dirname(dir);
  }
  return dir.includes(NODE_MODULES) ? dir : null;
}

function notice(root: string): Notice {
  const { name, version, license, repository, homepage } = manifestIn(root);
  return {
    name,
    version,
    license: license ?? null,
    source: repository ?? homepage ?? null,
    texts: licenseTexts(root),
  };
}

/** The notices of every installed package the given bundled modules come from. */
export function npmNotices(moduleIds: Iterable<string>): Notice[] {
  const roots = new Set([...moduleIds].flatMap((id) => packageRoot(id) ?? []));
  return [...roots].map(notice);
}
