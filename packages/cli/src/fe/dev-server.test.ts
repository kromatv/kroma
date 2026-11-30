import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODULE_SCHEMA_VERSION } from '@kromatv/registry';
import { afterAll, describe, expect, it } from 'vitest';
import { openProject } from '../project';
import { serveUi, uiServerConfig } from './dev-server';

const REPO = fileURLToPath(new URL('../../../..', import.meta.url));
const dir = realpathSync(mkdtempSync(join(tmpdir(), 'kroma-dev-ui-')));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function write(rel: string, body: string): void {
  const at = join(dir, rel);
  mkdirSync(join(at, '..'), { recursive: true });
  writeFileSync(at, body);
}

write(
  'module.json',
  JSON.stringify({
    schemaVersion: MODULE_SCHEMA_VERSION,
    id: 'tv.acme.notes',
    name: 'Notes',
    version: '0.1.0',
  }),
);
write('locales/en.json', JSON.stringify({ title: 'Notes' }));
symlinkSync(join(REPO, 'node_modules'), join(dir, 'node_modules'));
write(
  'ui/src/module.tsx',
  [
    "import { defineModule } from '@kromatv/module-sdk';",
    "import { lazy } from 'react';",
    '',
    'export default defineModule({',
    "  routes: [{ path: 'notes', element: lazy(() => import('./page')) }],",
    '});',
    '',
  ].join('\n'),
);
write(
  'ui/src/page.tsx',
  ['export default function NotesPage() {', '  return <p>notes</p>;', '}', ''].join('\n'),
);

const PAGE_ORIGIN = 'https://kroma.example';

describe('serveUi', () => {
  it('serves the entry rewritten to read the host, to the page on the server origin', async () => {
    const ui = await serveUi(openProject(dir), `${PAGE_ORIGIN}/`);
    try {
      expect(ui?.entry).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/src\/module\.tsx$/);
      const res = await fetch(ui?.entry ?? '', { headers: { origin: PAGE_ORIGIN } });
      const code = await res.text();

      expect(res.headers.get('access-control-allow-origin')).toBe(PAGE_ORIGIN);
      expect(code).toContain('__kroma_shared("react")');
      expect(code).toContain('import.meta.hot.accept(');
    } finally {
      await ui?.close();
    }
  });

  it('compiles a page against the JSX runtime a production host provides', async () => {
    const ui = await serveUi(openProject(dir), PAGE_ORIGIN);
    try {
      const code = await (await fetch(new URL('/src/page.tsx', ui?.entry))).text();

      expect(code).toContain('__kroma_shared("react/jsx-runtime")');
      expect(code).not.toContain('jsxDEV');
    } finally {
      await ui?.close();
    }
  });

  it('serves nothing for a module without a frontend', async () => {
    const project = { ...openProject(dir), ui: null };

    await expect(serveUi(project, PAGE_ORIGIN)).resolves.toBeNull();
  });
});

describe('uiServerConfig', () => {
  it('listens on loopback only, on a port the system picks', () => {
    const project = openProject(dir);
    const config = uiServerConfig(project, { dir: join(dir, 'ui'), entry: '' }, PAGE_ORIGIN);

    expect(config.server?.host).toBe('127.0.0.1');
    expect(config.server?.port).toBe(0);
  });
});
