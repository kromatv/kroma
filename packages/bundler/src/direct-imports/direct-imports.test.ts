import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { directImports } from './direct-imports';

let root: string;
let server: ViteDevServer;

const write = (file: string, code: string) => writeFileSync(join(root, file), code);

const served = async (file: string) => (await server.transformRequest(`/${file}`))?.code ?? '';

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'kroma-direct-imports-')));
  write('button.ts', 'export const Button = 1; export default Button;');
  write('text.ts', 'export const Text = 2;');
  write('kit.ts', "export * from './button'; export { Text as Words } from './text';");
  server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    plugins: [directImports()],
  });
});

afterEach(async () => {
  await server.close();
  rmSync(root, { recursive: true });
});

describe('directImports', () => {
  it('asks the file that declares each name, on as many lines as before', async () => {
    write(
      'page.ts',
      "import {\n  Button,\n  Words as W,\n} from './kit';\nexport const page = [Button, W];",
    );

    const code = await served('page.ts');

    expect(code).toContain('import { Button as Button } from "/button.ts"');
    expect(code).toContain('import { Text as W } from "/text.ts"');
    expect(code).not.toContain('/kit.ts');
  });

  it('sends what a file exports from another the same way', async () => {
    write('page.ts', "export { Words } from './kit';\nexport const page = 1;");

    expect(await served('page.ts')).toContain('export { Text as Words } from "/text.ts"');
  });

  it('sends a name that is taken, then passed on, once', async () => {
    write(
      'page.ts',
      "import { Words } from './kit';\nexport const page = Words;\nexport { Words };",
    );

    const code = await served('page.ts');

    expect(code).toContain('import { Text as Words } from "/text.ts";\nexport const page');
    expect(code).toContain('export { Words };');
  });

  it('leaves a whole module, an effect, a file that declares its names and a script alone', async () => {
    write('raw.js', 'export const raw = 1;');
    write(
      'page.ts',
      "import * as kit from './kit';\nimport './kit';\nimport one, { Button } from './button';\nimport { raw } from './raw.js';\nexport const page = [kit, one, Button, raw];",
    );

    const code = await served('page.ts');

    expect(code).toContain('import * as kit from "/kit.ts"');
    expect(code).toContain('import "/kit.ts"');
    expect(code).toContain('import one, { Button } from "/button.ts"');
    expect(code).toContain('import { raw } from "/raw.js"');
  });

  it('follows a file that starts passing on another name', async () => {
    write('page.ts', "import { Words } from './kit';\nexport const page = Words;");
    await served('page.ts');

    write('kit.ts', "export { Button as Words } from './button';");
    server.watcher.emit('change', join(root, 'kit.ts'));

    await expect.poll(() => served('page.ts')).toContain('from "/button.ts"');
  });
});
