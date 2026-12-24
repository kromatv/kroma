// The web client's build stamp, served as `virtual:build-info` - a module
// with no file on disk. The web app is a static SPA, so identity is
// collected once at build time here rather than read at runtime.

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildInfoPlugin, builtFrom } from './build-info';

const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));
const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));

const VIRTUAL = 'virtual:build-info';
const RESOLVED = `\0${VIRTUAL}`;

interface Hooks {
  name: string;
  configResolved: (this: unknown, config: { root: string }) => void;
  resolveId: (source: string) => string | null;
  load: (id: string) => string | null;
}

function hooks(root = PROJECT_ROOT): Hooks {
  const plugin = buildInfoPlugin() as unknown as Hooks;
  plugin.configResolved.call(null, { root });
  return plugin;
}

describe('the plugin', () => {
  it('is named, so it can be found in a build log', () => {
    expect(hooks().name).toBe('kroma-build-info');
  });
});

describe('builtFrom', () => {
  it('asks git once for a client, however often its config is read', () => {
    expect(builtFrom(PROJECT_ROOT)).toBe(builtFrom(PROJECT_ROOT));
    expect(builtFrom(PROJECT_ROOT)).not.toBe(builtFrom(REPO_ROOT));
  });
});

describe('resolving the virtual id', () => {
  it('claims the specifier the app imports', () => {
    expect(hooks().resolveId(VIRTUAL)).toBe(RESOLVED);
  });

  it('prefixes the resolved id with a NUL', () => {
    // Rollup's convention for "this id is mine": without it, another plugin or
    // Rollup's own file resolution tries to read it from disk.
    expect(hooks().resolveId(VIRTUAL)?.startsWith('\0')).toBe(true);
  });

  it('claims nothing else', () => {
    const { resolveId } = hooks();
    for (const source of ['virtual:something-else', './build-info', 'react', RESOLVED, '']) {
      expect(resolveId(source)).toBeNull();
    }
  });
});

describe('serving the module', () => {
  it('answers for the RESOLVED id', () => {
    expect(hooks().load(RESOLVED)).toBeTypeOf('string');
  });

  it('does NOT answer for the raw specifier', () => {
    // Answering here would serve the module before any other plugin has had a
    // chance to resolve it.
    expect(hooks().load(VIRTUAL)).toBeNull();
  });

  it('answers for nothing else', () => {
    const { load } = hooks();
    for (const id of ['\0virtual:other', '/src/main.tsx', '']) {
      expect(load(id)).toBeNull();
    }
  });

  it('offers both import styles', () => {
    const code = hooks().load(RESOLVED) ?? '';
    // `import buildInfo from` and `import { commit } from` both have to work;
    // the app uses one and the settings panel the other.
    expect(code).toContain('export default');
    expect(code).toMatch(/export const \{[^}]*commit[^}]*\}/);
  });

  it('serves constants, not code that reads anything', () => {
    const code = hooks().load(RESOLVED) ?? '';
    // Nothing of Node ships to a static SPA; a `require` or an `execSync` here
    // would be a build that cannot run in a browser.
    expect(code).not.toContain('require(');
    expect(code).not.toContain('execSync');
    expect(code).not.toContain('process.');
  });
});

function stamp(projectRoot = PROJECT_ROOT): object {
  const code = hooks(projectRoot).load(RESOLVED) ?? '';
  const json = /export default (\{.*?\});/s.exec(code)?.[1];
  if (!json) {
    throw new Error('no default export in the generated module');
  }
  const parsed: unknown = JSON.parse(json);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('build stamp is not an object');
  }
  return parsed;
}

describe('the stamp it serves', () => {
  it('carries every field the app reads', () => {
    expect(Object.keys(stamp()).sort()).toEqual(
      [
        'branch',
        'build',
        'buildDate',
        'commit',
        'commitFull',
        'dirty',
        'repository',
        'version',
      ].sort(),
    );
  });

  it("stamps the PRODUCT's version, which is the server's and nobody else's", () => {
    // Not the client's own package.json: releases move server/Cargo.toml alone,
    // so a client stamping its manifest advertised a number that had not moved
    // in thirty releases.
    const cargo = readFileSync(join(REPO_ROOT, 'server', 'Cargo.toml'), 'utf8');
    expect(Reflect.get(stamp(), 'version')).toBe(/^version\s*=\s*"([^"]+)"/m.exec(cargo)?.[1]);
  });

  it('carries a real ISO build date', () => {
    expect(() => new Date(String(Reflect.get(stamp(), 'buildDate'))).toISOString()).not.toThrow();
  });

  it('says `unknown` rather than throwing outside a checkout', () => {
    // This test runs inside one, so the values are real - what is pinned is that
    // each git field is a STRING either way. A build from a source tarball still
    // has to produce a site.
    for (const key of ['commit', 'commitFull', 'branch']) {
      expect(Reflect.get(stamp(), key)).toBeTypeOf('string');
      expect(Reflect.get(stamp(), key)).not.toBe('');
    }
    expect(Reflect.get(stamp(), 'dirty')).toBeTypeOf('boolean');
  });

  it('reads `unknown` off a source tree with no git in it', () => {
    const root = mkdtempSync(join(tmpdir(), 'kroma-build-info-'));
    writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '9.9.9' }));
    try {
      const outside = stamp(root);
      expect(Reflect.get(outside, 'version')).toBe('9.9.9');
      expect(Reflect.get(outside, 'commit')).toBe('unknown');
      expect(Reflect.get(outside, 'commitFull')).toBe('unknown');
      expect(Reflect.get(outside, 'branch')).toBe('unknown');
      expect(Reflect.get(outside, 'repository')).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('is the same object on every load, collected ONCE', () => {
    // Per build, not per request: a dev server serving a new buildDate on each
    // reload would invalidate the module for every page that imports it. One
    // plugin instance deliberately - a second one is a second build, and is
    // entitled to its own stamp.
    const plugin = hooks();
    expect(plugin.load(RESOLVED)).toBe(plugin.load(RESOLVED));
  });
});
