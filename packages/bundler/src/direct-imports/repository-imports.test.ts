import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { doorsHash, repositoryImports } from './repository-imports';

const REPO = fileURLToPath(new URL('../../../..', import.meta.url));

let root: string;

const at = (file: string) => join(root, 'packages', file);

function write(file: string, code: string): void {
  mkdirSync(dirname(at(file)), { recursive: true });
  writeFileSync(at(file), code);
}

const rewrite = (code: string, own: string[] = []) =>
  repositoryImports({ root, own }).rewrite(code, at('tv/src/home/page.tsx'));

const hash = (own: string[] = []) => doorsHash({ root, own });

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'kroma-repository-imports-')));
  write('ui/src/kit.ts', "export * from './atoms';\nexport type { Look } from './look';");
  write('ui/src/atoms/index.ts', "export { Box } from './box.component';\nexport * from './text';");
  write('ui/src/atoms/box.component.tsx', 'export const Box = () => null;');
  write('ui/src/atoms/text/index.tsx', 'export const Text = () => null;');
  write('tv/src/shared/index.ts', "export { near } from './near';");
  write('tv/src/shared/near.ts', 'export const near = 1;');
  write('tv/src/home/tile.ts', "export { near as tile } from '../shared/near';");
});

afterEach(() => rmSync(root, { recursive: true }));

describe('repositoryImports', () => {
  it('sends each name to the file that declares it, through every door on the way', async () => {
    const code = await rewrite(
      "import {\n  Box,\n  Text as Words,\n} from '#ui/kit';\nBox(Words);",
    );

    expect(code).toBe(
      'import { Box as Box } from "../../../ui/src/atoms/box.component"; ' +
        'import { Text as Words } from "../../../ui/src/atoms/text/index";\n\n\n\nBox(Words);',
    );
  });

  it('names a file beside the one that asks as a relative import', async () => {
    const code = await rewrite("export { tile } from './tile';");

    expect(code).toBe('export { near as tile } from "../shared/near";');
    write('tv/src/home/near.ts', 'export const near = 2;');
    write('tv/src/home/tile.ts', "export { near as tile } from './near';");
    expect(await rewrite("export { tile } from './tile';")).toBe(
      'export { near as tile } from "./near";',
    );
  });

  it('drops the types a statement asks for and leaves one of types alone', async () => {
    const mixed = await rewrite("import { Box, type Look } from '#ui/kit';");
    const types = "import type { Look } from '#ui/kit';\nimport { type Look as L } from '#ui/kit';";

    expect(mixed).toBe('import { Box as Box } from "../../../ui/src/atoms/box.component";');
    expect(await rewrite(types)).toBe(types);
  });

  it('keeps the specifier of a name it cannot follow', async () => {
    const code = await rewrite("import { Box, Gone } from '#ui/kit';");

    expect(code).toContain('import { Gone as Gone } from "#ui/kit";');
  });

  it('leaves what the client answers itself, a package and a script as they are', async () => {
    const code =
      "import { near } from '#tv/shared';\nimport { z } from 'zod';\nimport { a } from './a.js';\nimport { b } from '@kromatv/nowhere';";

    expect(await rewrite(code, ['#tv/shared'])).toBe(code);
  });

  it('stops at a door that has a twin for one platform', async () => {
    write('ui/src/atoms/index.web.ts', "export { Box } from './box-for-browsers';");

    const code = await rewrite("import { Box } from '#ui/kit';");

    expect(code).toBe('import { Box as Box } from "../../../ui/src/atoms/index";');
  });

  it('stops at a door that imports a file for what it does', async () => {
    write('ui/src/kit.ts', "import './register';\nexport * from './atoms';");
    const code = "import { Box } from '#ui/kit';";

    expect(await rewrite(code)).toBe(code);
  });

  it('follows the kit by the name of its package', async () => {
    const file = join(REPO, 'packages/tv/src/page.tsx');

    const code = await repositoryImports({ root: REPO, own: [] }).rewrite(
      "import { Box } from '@kromatv/ui/kit';",
      file,
    );

    expect(code).toBe(
      'import { Box as Box } from "../../ui/src/components/atoms/box/box.component";',
    );
  });

  it('leaves a package of ours that was built as it is, though its source lies beside it', async () => {
    const code = "import { a } from '@kromatv/built';";
    write('../node_modules/@kromatv/built/package.json', '{ "exports": "./index.js" }');
    write('../node_modules/@kromatv/built/index.js', "export { a } from './a';");
    write('../node_modules/@kromatv/built/a.ts', 'export const a = 1;');

    expect(await rewrite(code)).toBe(code);
  });

  it('takes no type for markup in a file that can hold none', async () => {
    const same = 'export const same = <T>(one: T) => one;\n';
    const code = `${same}export { near } from '#tv/shared';`;

    const sent = await repositoryImports({ root, own: [] }).rewrite(code, at('tv/src/same.ts'));

    expect(sent).toBe(`${same}export { near as near } from "./shared/near";`);
  });

  it('leaves a file that is not TypeScript as it is', async () => {
    const code = "import { Box } from '#ui/kit';";

    expect(await repositoryImports({ root, own: [] }).rewrite(code, at('tv/src/a.mdx'))).toBe(code);
  });
});

describe('doorsHash', () => {
  it('moves when a door sends a name elsewhere, and not when a component changes', () => {
    const before = hash();

    write('ui/src/atoms/box.component.tsx', 'export const Box = () => 1;');
    expect(hash()).toBe(before);

    write('ui/src/atoms/index.ts', "export { Box } from './text';");
    expect(hash()).not.toBe(before);
  });

  it('moves with a twin for one platform and with what the client answers itself', () => {
    const before = hash();

    expect(hash(['#tv/shared'])).not.toBe(before);
    write('ui/src/atoms/box.component.web.tsx', 'export const Box = () => 2;');
    expect(hash()).not.toBe(before);
  });
});
