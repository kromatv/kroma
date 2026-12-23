import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { PUBLIC_NAME } from '@kromatv/module-sdk/shared';
import { z } from 'zod';
import { openProject, type Project } from '../project';
import { byCodeUnit } from '../sort';
import { files } from './render';
import { CLI_ROOT } from './versions';

export type Example = Pick<Project, 'dir' | 'manifest'>;

const EXAMPLES = join(CLI_ROOT, 'examples');

/** What building or checking an example leaves in its folder, and the
 *  `.gitignore` a template brings. */
const LEFT_OUT = new Set(['node_modules', 'dist', '.bundle', 'target', '.gitignore']);

const PackageJson = z.looseObject({ dependencies: z.record(z.string(), z.string()) });

/** The examples this CLI carries, by name. */
export function exampleNames(): string[] {
  return existsSync(EXAMPLES) ? readdirSync(EXAMPLES).sort(byCodeUnit) : [];
}

/** The example called `name`, or an error that lists the ones there are. */
export function exampleNamed(name: string): Example {
  const names = exampleNames();
  if (!names.includes(name)) {
    throw new Error(`no example is called "${name}"; there is ${names.join(', ')}`);
  }
  return openProject(join(EXAMPLES, name));
}

function onSdk(manifest: string, sdk: string): string {
  const pkg = PackageJson.parse(JSON.parse(manifest));
  const dependencies = { ...pkg.dependencies, [PUBLIC_NAME]: sdk };
  return `${JSON.stringify({ ...pkg, dependencies }, null, 2)}\n`;
}

/** Copies an example into `target` under another id, on the SDK `sdk`. Returns
 *  the paths written. */
export function copyExample(
  { dir, manifest }: Example,
  { id, target, sdk }: { id: string; target: string; sdk: string },
): string[] {
  const kept = files(dir)
    .map((file) => relative(dir, file))
    .filter((rel) => !rel.split('/').some((part) => LEFT_OUT.has(part)));
  for (const rel of kept) {
    const own = readFileSync(join(dir, rel), 'utf8').replaceAll(manifest.id, id);
    const out = join(target, rel);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, rel === 'package.json' ? onSdk(own, sdk) : own);
  }
  return kept;
}
