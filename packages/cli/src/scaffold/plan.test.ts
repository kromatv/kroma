import { describe, expect, it } from 'vitest';
import { slugOf, templateVars, treesFor } from './plan';
import { answers, V } from './plan.fixture';

describe('slugOf', () => {
  it('takes the last label of a reverse-DNS id, hyphens and all', () => {
    expect(slugOf('tv.acme.notes')).toBe('notes');
    expect(slugOf('tv.acme.my-notes')).toBe('my-notes');
    expect(slugOf('notes')).toBe('notes');
  });
});

const trees = (over: Parameters<typeof answers>[0]) => treesFor(answers(over));

describe('treesFor', () => {
  it('renders a kind from the trees that kind has, around the sample it starts from', () => {
    expect(trees({ kind: 'full' })).toEqual([
      'base',
      'checked',
      'standalone',
      'toolchain',
      'standalone-server',
      'ui',
      'samples/hello/ui',
      'server',
      'samples/hello/server',
    ]);
    expect(trees({ kind: 'ui' })).toEqual([
      'base',
      'checked',
      'standalone',
      'ui',
      'samples/page/ui',
    ]);
  });

  it('starts a module that keeps a database from one that uses it', () => {
    expect(trees({ kind: 'server', storage: true })).toEqual([
      'base',
      'checked',
      'standalone',
      'toolchain',
      'standalone-server',
      'server',
      'samples/notes/server',
    ]);
  });

  it('leaves out in the repository what the repository already gives', () => {
    expect(trees({ home: 'kroma' }).filter((tree) => tree.startsWith('standalone'))).toEqual([]);
  });
});

describe('templateVars', () => {
  it('names the crate, the page and the struct after the slug', () => {
    const vars = templateVars(answers({ id: 'tv.acme.my-notes' }), V);

    expect(vars).toMatchObject({
      SLUG: 'my-notes',
      PAGE: 'MyNotesPage',
      STRUCT: 'MyNotesModule',
      CRATE: 'kroma-module-my-notes',
      CRATE_IDENT: 'kroma_module_my_notes',
      RUST_CHANNEL: '1.99.0',
    });
  });

  it('points the crates at the workspace in the repository and at node_modules outside it', () => {
    expect(templateVars(answers({ home: 'kroma' }), V)).toMatchObject({
      SDK: '@kromatv/module-sdk',
      SDK_CRATES: '../../../server/crates',
    });
    expect(templateVars(answers(), V)).toMatchObject({
      SDK: '@kromatv/sdk',
      SDK_CRATES: '../node_modules/@kromatv/sdk/rust',
    });
  });

  it('builds in the repository with the dev profile its modules share, and outside with its own config', () => {
    expect(templateVars(answers({ home: 'kroma' }), V).DEV_PROFILE).toBe(
      '\n\n[profile.dev]\ndebug = false',
    );
    expect(templateVars(answers(), V).DEV_PROFILE).toBe('');
  });

  it('runs the CLI from the repository root inside a checkout and from the package outside it', () => {
    expect(templateVars(answers({ home: 'kroma' }), V)).toMatchObject({
      KROMA: 'bun run kroma',
      HERE: ' modules/tv.acme.notes',
    });
    expect(templateVars(answers(), V)).toMatchObject({ KROMA: 'bunx kroma', HERE: '' });
  });

  it('asks for storage only for a module that keeps a database', () => {
    expect(templateVars(answers({ storage: true }), V).SDK_FEATURES).toBe(
      ', features = ["storage"]',
    );
    expect(templateVars(answers(), V).SDK_FEATURES).toBe('');
  });

  it('describes the folders the module has, and how to run the tests it has', () => {
    const page = templateVars(answers({ kind: 'ui' }), V);
    const component = templateVars(answers({ kind: 'server', storage: true }), V);
    const inRepo = templateVars(answers({ kind: 'ui', home: 'kroma' }), V);

    expect(page.LAYOUT).toContain('`ui/`');
    expect(page.LAYOUT).not.toContain('`server/`');
    expect(page.TESTS).toContain('bunx kroma test');
    expect(component.LAYOUT).toContain('`migrations/`');
    expect(component.LAYOUT).not.toContain('`ui/`');
    expect(component.TESTS).toContain('bunx kroma test');
    expect(inRepo.TESTS).toBe('');
  });
});
