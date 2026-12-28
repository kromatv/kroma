import { basename } from 'node:path';
import { PUBLIC_NAME } from '@kromatv/module-sdk/shared';
import { type Json, REACT, TESTS, TYPES } from './manifests';
import { MODULE_FOLDERS } from './place';
import { sdkSpec, type Versions, versions } from './versions';
import { renderTrees, writeJson } from './write';

const TREES = ['repository', 'checked', 'toolchain'];

function nameOf(dir: string): string {
  const slug = basename(dir)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'kroma-modules';
}

function packageOf(name: string, v: Versions): Json {
  return {
    name,
    version: '0.0.0',
    private: true,
    type: 'module',
    workspaces: [MODULE_FOLDERS],
    scripts: {
      dev: 'kroma dev',
      test: 'kroma test',
      check: 'kroma check',
      build: 'kroma build',
    },
    dependencies: { [PUBLIC_NAME]: sdkSpec(v), react: REACT },
    devDependencies: { ...TESTS, ...TYPES },
  };
}

/** Writes into `target` what the modules of one repository share: the SDK, the
 *  toolchain and the workflows. Returns the paths written. */
export function writeRepository(target: string): string[] {
  const v = versions(target);
  const name = nameOf(target);
  return [
    ...renderTrees(TREES, target, { NAME: name, RUST_CHANNEL: v.rustChannel }),
    writeJson(target, 'package.json', packageOf(name, v)),
  ];
}
