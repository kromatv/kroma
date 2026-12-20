import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { matchesAny } from '../glob';
import { root } from '../root';
import { APPS, readWorkspaces, type TestFlightApp } from './app-inputs';

const workspaces = readWorkspaces();

function appDir(app: TestFlightApp): string {
  return workspaces.get(app.workspace)?.dir ?? '';
}

function projectKey(app: TestFlightApp): string[] {
  const workflow = readFileSync(join(root, '.github/workflows', app.workflow), 'utf8');
  const hashed =
    /key: ios-[\w-]+\$\{\{ env\.XCODE_VERSION \}\}-\$\{\{ hashFiles\((.+?)\) \}\}/.exec(
      workflow,
    )?.[1];
  return [...(hashed ?? '').matchAll(/'([^']+)'/g)].map((entry) => entry[1] ?? '');
}

function filesUnder(dir: string): string[] {
  if (!existsSync(join(root, dir))) {
    return [];
  }
  return readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(root.length + 1));
}

function nativeSources(dir: string): string[] {
  const modules = filesUnder(`${dir}/modules`).filter((file) =>
    /^[^/]+\/[^/]+\/modules\/[^/]+\/(?:expo-module\.config\.json|ios\/.+)$/.test(file),
  );
  return [...modules, ...filesUnder(`${dir}/targets`)];
}

describe.each(Object.values(APPS))('the cached iOS project of $workspace', (app) => {
  it('is generated again when the app config changes', () => {
    const config = ['app.json', 'app.config.ts'].map((name) => `${appDir(app)}/${name}`);

    expect(config.filter((file) => !matchesAny(file, projectKey(app)))).toEqual([]);
  });

  it('is generated again when a local native module or target changes', () => {
    const sources = nativeSources(appDir(app));

    expect(sources.length).toBeGreaterThan(0);
    expect(sources.filter((file) => !matchesAny(file, projectKey(app)))).toEqual([]);
  });
});
