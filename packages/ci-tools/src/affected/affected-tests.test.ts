import { describe, expect, it } from 'vitest';
import { affectedTests } from './affected-tests';
import { manifest, treeOf } from './tree.fixture';

const tree = treeOf({
  'vitest.config.ts':
    "import { names } from './packages/ui/vite/names';\ndir('./clients/mobile/test/safe-area.ts');\n",
  'vitest.setup.ts': '',
  'packages/ui/package.json': manifest({
    name: '@kromatv/ui',
    exports: { './kit': './src/kit.ts' },
  }),
  'packages/ui/vite/names.ts':
    "import type { Card } from '../src/card';\nimport { split } from './split';\n",
  'packages/ui/vite/split.ts': '',
  'packages/ui/vite/split.web.ts': '',
  'clients/mobile/test/safe-area.ts': '',
  'packages/ui/src/kit.ts': "export { Card } from './card';\n",
  'packages/ui/src/card.tsx': "import { glow } from './glow';\nt('notifications.read');\n",
  'packages/ui/src/glow.ts': '',
  'packages/ui/src/glow.web.ts': '',
  'packages/ui/src/card.test.tsx': "import { Card } from './card';\n",
  'packages/ui/src/words.test.ts': "import.meta.glob('../../core/src/locales/*/*.json');\n",
  'packages/tv/package.json': manifest({ name: '@kromatv/tv' }),
  'packages/tv/src/home.tsx': "import { Card } from '@kromatv/ui/kit';\n",
  'packages/tv/src/home.test.tsx': "vi.mock('./home');\n",
  'packages/tv/src/shared.ts': "const SHARED = ['@kromatv/ui/kit'];\n",
  'packages/tv/src/shared.test.ts': "import { SHARED } from './shared';\n",
  'packages/core/src/locales/fr/notifications.json': '{}',
  'packages/core/src/i18n.ts': "import.meta.glob('./locales/*/*.json');\n",
  'packages/core/src/i18n.test.ts': "import { i18n } from './i18n';\n",
  'apps/www/package.json': manifest({ name: '@kromatv/site' }),
  'apps/www/messages/fr.json': '{}',
  'apps/www/src/page.test.tsx': "import { m } from '#site/generated/messages';\n",
  'packages/cli/src/root.ts': 'const here = import.meta.dirname;\n',
  'packages/cli/src/lazy.ts': "import { readFileSync } from 'node:fs';\n",
  'packages/cli/src/sweep.test.ts': "import { here } from './root';\nawait import('./lazy');\n",
  'packages/cli/src/typed.test.ts':
    "import { here } from './root';\nlet it: typeof import('./lazy');\n",
});

const READER = 'packages/cli/src/sweep.test.ts';

const reachedBy = (...changed: string[]) => {
  const tests = affectedTests(changed, tree);
  return tests === 'all' ? tests : tests.filter((file) => file !== READER);
};

describe('affectedTests', () => {
  it('follows imports, mocks and packages from what changed to the tests that name it', () => {
    expect(reachedBy('packages/ui/src/glow.web.ts')).toEqual([
      'packages/ui/src/card.test.tsx',
      'packages/tv/src/home.test.tsx',
    ]);
  });

  it('still finds who used a file that is gone', () => {
    expect(reachedBy('packages/ui/src/glow.native.ts')).toEqual([
      'packages/ui/src/card.test.tsx',
      'packages/tv/src/home.test.tsx',
    ]);
  });

  it('runs a test that changed, and nothing else for it', () => {
    expect(reachedBy('packages/tv/src/shared.test.ts')).toEqual(['packages/tv/src/shared.test.ts']);
  });

  it('gives a message only to who names its namespace and to a test that globs the catalogs', () => {
    expect(reachedBy('packages/core/src/locales/fr/notifications.json')).toEqual([
      'packages/ui/src/card.test.tsx',
      'packages/ui/src/words.test.ts',
      'packages/tv/src/home.test.tsx',
    ]);
  });

  it('counts a file of data as a change to its whole workspace', () => {
    expect(reachedBy('apps/www/messages/fr.json')).toEqual(['apps/www/src/page.test.tsx']);
  });

  it('reaches no test from Rust, prose or a file outside every workspace', () => {
    const changed = ['packages/ui/README.md', 'server/src/main.rs', 'docs/ci.md'];

    expect(reachedBy(...changed)).toEqual([]);
  });

  it('always runs a test that finds the files it reads by itself', () => {
    expect(affectedTests([], tree)).toEqual([READER]);
  });

  it.each([
    ['the runner', 'vitest.setup.ts'],
    ['a plugin the runner imports', 'packages/ui/vite/split.ts'],
    ['a stand-in the runner names', 'clients/mobile/test/safe-area.ts'],
    ['what is installed', 'bun.lock'],
    ['a patch', 'patches/vite.patch'],
    ['the workflow', '.github/workflows/ci.yml'],
    ['the selection itself', 'packages/ci-tools/src/affected/links.ts'],
  ])('runs every test when a change touches %s', (_case, file) => {
    expect(reachedBy(file)).toBe('all');
  });

  it('runs every test when the change cannot be listed', () => {
    expect(affectedTests('all', tree)).toBe('all');
  });
});
