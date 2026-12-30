import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCacheKey, type TransformInput, transform } from './mdx-transformer.cjs';

const VARIABLE = 'KROMA_METRO_BABEL_TRANSFORMER';

const inherited = process.env[VARIABLE];

// Metro hands a babel transformer none of its config, so the wrapped one comes through the
// environment.
function wraps(source: string): void {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-mdx-transformer-'));
  const file = join(dir, 'upstream.cjs');
  writeFileSync(file, source);
  process.env[VARIABLE] = file;
}

const ECHO = 'module.exports = { transform: (input) => input };';

const REPO = fileURLToPath(new URL('../../../..', import.meta.url));

const going = (filename: string, src: string): TransformInput => ({
  src,
  filename,
  options: { dev: false },
  plugins: null,
});

afterEach(() => {
  if (inherited === undefined) {
    delete process.env[VARIABLE];
  } else {
    process.env[VARIABLE] = inherited;
  }
});

describe('the transformer Metro reaches a .docs.mdx through', () => {
  it('compiles the file to a component before the transformer it wraps sees it', async () => {
    wraps(ECHO);

    const out = (await transform(going('/kit/list-row.docs.mdx', '# Anatomy\n'))) as TransformInput;

    expect(out.src).toContain('MDXContent');
    expect(out.src).toContain('Anatomy');
    expect(out.filename).toBe('/kit/list-row.docs.mdx');
    expect(out.options).toEqual({ dev: false });
  });

  it('hands every other file down untouched', async () => {
    wraps(ECHO);

    const out = (await transform(
      going('/kit/list-row.tsx', 'export const a = 1;'),
    )) as TransformInput;

    expect(out.src).toBe('export const a = 1;');
  });

  it('names what the kit doors export from a module, as the browser build does', async () => {
    wraps(ECHO);
    const input = going('packages/ui/src/components/atoms/box/box.component.tsx', '');

    const out = await transform({ ...input, options: { projectRoot: REPO } });

    expect(out).toMatchObject({ src: expect.stringContaining('__kromaName(Column, "Column");') });
  });

  it('gives a component that reads its styles the hook that binds them', async () => {
    wraps(ECHO);
    const source =
      "import { Box, styles } from '@kromatv/ui/kit';\nconst s = styles({ row: { p: 4 } });\nexport const Row = () => <Box style={s.row} />;\n";

    const out = await transform(going('/kit/row.tsx', source));

    expect(out).toMatchObject({ src: expect.stringContaining('const s$ = useKitStyles(s);') });
  });

  it('sends the names of a release bundle to the files that declare them, where a client asks', async () => {
    wraps(ECHO);
    const input = going(
      'packages/tv/src/page.ts',
      "import { Box } from '@kromatv/ui/kit';\nBox();\n",
    );
    const options = { projectRoot: REPO, dev: false };

    const asWritten = await transform({ ...input, options });
    vi.stubEnv('KROMA_METRO_DIRECT_IMPORTS', '[]');
    const direct = await transform({ ...input, options });
    const dev = await transform({ ...input, options: { ...options, dev: true } });

    expect(asWritten).toMatchObject({ src: input.src });
    expect(direct).toMatchObject({
      src: 'import { Box as Box } from "../../ui/src/components/atoms/box/box.component";\nBox();\n',
    });
    expect(dev).toMatchObject({ src: input.src });
  });

  it('keys the transform cache on what the client answers with its own files', () => {
    wraps(ECHO);
    const asWritten = getCacheKey();

    vi.stubEnv('KROMA_METRO_DIRECT_IMPORTS', '[]');
    const direct = getCacheKey();
    vi.stubEnv('KROMA_METRO_DIRECT_IMPORTS', '["#tv/shared/device/client-hardware"]');

    expect(new Set([asWritten, direct, getCacheKey()]).size).toBe(3);
  });

  it('names the variable it is missing rather than failing inside require', async () => {
    delete process.env[VARIABLE];

    await expect(transform(going('/kit/list-row.tsx', ''))).rejects.toThrow(VARIABLE);
  });

  it('keys the transform cache on its own source, under the key it wraps', () => {
    wraps("module.exports = { transform: (input) => input, getCacheKey: () => 'upstream' };");

    expect(getCacheKey()).toMatch(/^upstream\$[0-9a-f]{64}$/);
  });

  it('names nothing, under a key of its own, when the names are turned off', async () => {
    wraps(ECHO);
    const input = going('packages/ui/src/components/atoms/box/box.component.tsx', '');
    const named = getCacheKey();
    vi.stubEnv('KROMA_NAMES', '0');

    const out = await transform({ ...input, options: { projectRoot: REPO } });

    expect(out).toMatchObject({ src: '' });
    expect(getCacheKey()).not.toBe(named);
  });

  it('keys on its own source alone where the wrapped transformer has no key', () => {
    wraps(ECHO);

    expect(getCacheKey()).toMatch(/^\$[0-9a-f]{64}$/);
  });
});
