import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkWorkspace } from './check.ts';
import { workspace } from './workspace.ts';

describe('the catalogs of this repository', () => {
  it('hold: every file, every translation and every lock', () => {
    expect(checkWorkspace(workspace())).toEqual([]);
  });

  it('name the app first, then every module that ships messages, then the website', () => {
    const [app, ...rest] = workspace();

    expect(app?.name).toBe('core');
    expect(rest.at(-1)?.name).toBe('www');
    expect(rest.every((set) => set.layout === 'flat' && set.project.source === 'en')).toBe(true);
  });
});

describe('the catalogs of another tree', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'kroma-i18n-workspace-'));
    put('packages/core/src/locales/i18n.json', {
      source: 'fr',
      locales: { en: { stage: 'stable' }, de: { stage: 'beta' } },
    });
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function put(path: string, content: unknown) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), JSON.stringify(content));
  }

  it('are the app’s alone where there is no module', () => {
    expect(workspace(root).map((set) => set.name)).toEqual(['core']);
  });

  it('are the app’s and the modules’ where there is no website', () => {
    put('modules/tv.acme.zebra/locales/en.json', {});
    put('modules/tv.acme.notes/locales/en.json', {});
    put('modules/tv.acme.silent/module.json', {});
    put('packages/plus/worker/mail/locales/en.json', {});

    expect(workspace(root).map((set) => set.name)).toEqual([
      'core',
      'tv.acme.notes',
      'tv.acme.zebra',
    ]);
  });

  it('end with the letters and the website, in the languages the website lists', () => {
    put('modules/tv.acme.notes/locales/en.json', {});
    put('packages/plus/worker/mail/locales/en.json', {});
    put('apps/www/project.inlang/settings.json', { baseLocale: 'en', locales: ['en', 'fr', 'nl'] });

    const [letters, site] = workspace(root).slice(-2);

    expect([letters?.name, site?.name]).toEqual(['plus', 'www']);
    expect(letters?.project).toEqual(site?.project);
    expect(site?.project).toMatchObject({
      source: 'en',
      locales: { en: { stage: 'stable' }, fr: { stage: 'stable' }, nl: { stage: 'beta' } },
    });
  });

  it('are the website’s without the letters where nobody writes any', () => {
    put('modules/tv.acme.notes/locales/en.json', {});
    put('apps/www/project.inlang/settings.json', { baseLocale: 'en', locales: ['en'] });

    expect(workspace(root).map((set) => set.name)).toEqual(['core', 'tv.acme.notes', 'www']);
  });
});
