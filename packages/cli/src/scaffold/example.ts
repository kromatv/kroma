import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { PUBLIC_NAME } from '@kromatv/module-sdk/shared';
import { z } from 'zod';
import { openProject, type Project } from '../project';
import { byCodeUnit } from '../sort';
import type { Home } from './place';
import { files } from './render';
import { CLI_ROOT } from './versions';

export type Example = Pick<Project, 'dir' | 'manifest'>;

const EXAMPLES = join(CLI_ROOT, 'examples');

const LEFT_OUT = ['node_modules', 'dist', '.bundle', 'target', '.gitignore'];
const GIVEN = ['.cargo', '.github', '.vscode', 'rust-toolchain.toml'];

const PackageJson = z.looseObject({ dependencies: z.record(z.string(), z.string()) });

/** The examples this CLI carries, by name. */
export function exampleNames(): string[] {
  return readdirSync(EXAMPLES).sort(byCodeUnit);
}

/** The example called `name`, or an error that lists the ones there are. */
export function exampleNamed(name: string): Example {
  const names = exampleNames();
  if (!names.includes(name)) {
    throw new Error(`no example is called "${name}"; there is ${names.join(', ')}`);
  }
  return openProject(join(EXAMPLES, name));
}

/** Where an example's copy goes, and the SDK it is built on there. */
export interface Copy {
  id: string;
  target: string;
  home: Home;
  sdk: string;
}

function onSdk(manifest: string, { home, sdk }: Copy): string {
  const pkg = PackageJson.parse(JSON.parse(manifest));
  const { [PUBLIC_NAME]: _own, ...others } = pkg.dependencies;
  const dependencies = home === 'own' ? { [PUBLIC_NAME]: sdk, ...others } : others;
  return `${JSON.stringify({ ...pkg, dependencies }, null, 2)}\n`;
}

function contentOf(rel: string, text: string, copy: Copy): string {
  if (rel === 'package.json') {
    return onSdk(text, copy);
  }
  return rel === 'server/Cargo.toml' && copy.home !== 'own'
    ? text.replaceAll('../node_modules/', '../../../node_modules/')
    : text;
}

/** Copies an example into `copy.target` under another id. Returns the paths
 *  written. */
export function copyExample({ dir, manifest }: Example, copy: Copy): string[] {
  const left = new Set(copy.home === 'own' ? LEFT_OUT : [...LEFT_OUT, ...GIVEN]);
  const kept = files(dir)
    .map((file) => relative(dir, file))
    .filter((rel) => !rel.split('/').some((part) => left.has(part)));
  for (const rel of kept) {
    const own = readFileSync(join(dir, rel), 'utf8').replaceAll(manifest.id, copy.id);
    const out = join(copy.target, rel);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, contentOf(rel, own, copy));
  }
  return kept;
}
