import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiledForTests } from './compiled-for-tests';

const COUNTER = `export function Counter({ value }: { value: number }) {
  return <span>{value > 9 ? 'many' : value}</span>;
}`;

const root = mkdtempSync(join(tmpdir(), 'kroma-compiled-'));

let server: ViteDevServer;

beforeAll(async () => {
  server = await createServer({
    configFile: false,
    root,
    appType: 'custom',
    plugins: compiledForTests(),
    resolve: {
      alias: { react: dirname(createRequire(import.meta.url).resolve('react/package.json')) },
    },
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true },
  });
});

afterAll(async () => {
  await server.close();
});

async function served(path: string, source = COUNTER) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, source);
  return await server.transformRequest(`/${path}`);
}

const codeOf = async (path: string) => (await served(path))?.code;

describe('compiledForTests', () => {
  it('hands a component to the compiler, as an app does', async () => {
    expect(await codeOf('packages/ui/src/counter.component.tsx')).toContain(
      'react/compiler-runtime',
    );
  });

  it.each([
    'packages/ui/src/counter.test.tsx',
    'packages/ui/src/counter.fixture.tsx',
    'packages/app/src/features/widgets/counter.widget.tsx',
    'modules/tv.kroma.counter/ui/src/counter.tsx',
  ])('leaves %s as written, like the apps', async (path) => {
    const code = await codeOf(path);

    expect(code).toContain('Counter');
    expect(code).not.toContain('compiler-runtime');
  });

  it('leaves a module that holds nothing to compile as written', async () => {
    const [plugin] = compiledForTests();
    const source = 'export const twice = (value: number): number => 2 * value;';

    expect(plugin).toMatchObject({ name: 'kroma:oxc-react-compiler' });
    expect((await served('packages/ui/src/twice.ts', source))?.map).toMatchObject({
      sourcesContent: [source],
    });
  });

  it('keeps the caches out of the coverage report, and the branches of the source in it', async () => {
    const code = await codeOf('packages/ui/src/meter.component.tsx');

    expect(code).toContain('/* istanbul ignore else */ if (/* istanbul ignore next */ $[0] !==');
    expect(code).not.toMatch(/^\s*if \(\$/m);
    expect(code).toContain('value > 9 ? "many" : value');
  });
});
