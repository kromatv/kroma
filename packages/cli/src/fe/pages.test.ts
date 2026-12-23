import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { builtPages } from './pages';

let dir = '';

const built = (body: string) =>
  writeFileSync(
    join(dir, 'remoteEntry.js'),
    [
      'var shared = globalThis["__KROMA_SHARED__"];',
      'var { defineModule } = shared["@kromatv/module-sdk"];',
      'var { lazy, createContext } = shared["react"];',
      body,
    ].join('\n'),
  );

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-pages-'));
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('builtPages', () => {
  it('leaves nothing behind for the next frontend to read', async () => {
    built('export default defineModule({});');

    await builtPages(dir);

    expect(Reflect.has(globalThis, '__KROMA_SHARED__')).toBe(false);
  });

  it('lists the pages with a link, each where its section puts it', async () => {
    built(`export default defineModule({ pages: [
      { path: 'notes', component: lazy(() => null), nav: { section: 'library', label: 'nav.notes' } },
      { path: 'notes/setup', component: lazy(() => null), nav: { section: 'system', label: 'nav.setup' } },
      { path: 'notes/$id', component: lazy(() => null) },
    ] });`);

    expect(await builtPages(dir)).toEqual(['/notes', '/admin/notes/setup']);
  });

  it('loads a frontend that calls, constructs and prints what the host gives it', async () => {
    built(`var { z } = shared["zod"];
      var Theme = createContext(null);
      var client = new shared["@kromatv/client"].KromaClient(\`/api/\${Theme}\`);
      var Notes = z.array(z.object({ id: z.string() }));
      export default defineModule({ manifest: {}, id: 'tv.acme.notes' }, {
        pages: [{ path: 'notes', component: Theme.Provider, nav: { section: 'media' } }],
      });`);

    expect(await builtPages(dir)).toEqual(['/admin/notes']);
  });

  it('lists nothing for a module with panels only, or one with no frontend', async () => {
    built('export default defineModule({ settingsPanels: [] });');

    expect(await builtPages(dir)).toEqual([]);
    expect(await builtPages(join(dir, 'missing'))).toEqual([]);
  });

  it('lists nothing for a frontend that fails to load', async () => {
    built('document.querySelector("main").focus();');

    expect(await builtPages(dir)).toEqual([]);
  });
});
