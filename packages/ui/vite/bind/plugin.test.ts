import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { kromaBoundStyles, styleBinder } from './index.ts';

const repoRoot = fileURLToPath(new URL('../../../..', import.meta.url));

const FILE = `${repoRoot}packages/ui/src/row.tsx`;

const SOURCE =
  "import { styles } from '#ui/core';\nconst s = styles({ row: { p: 4 } });\nexport const useRow = () => s.row;\n";

describe('kromaBoundStyles', () => {
  it('runs ahead of the React Compiler, on the module as it is written', () => {
    const plugin = kromaBoundStyles({ repoRoot });

    const out = plugin.transform.handler(SOURCE, `${FILE}?v=1`);

    expect(plugin).toMatchObject({ enforce: 'pre', transform: { order: 'pre' } });
    expect(out?.code).toContain('const s$ = useKitStyles(s);');
    expect(out?.map.mappings).not.toBe('');
  });

  it("leaves a package's own files alone", () => {
    expect(styleBinder(repoRoot)(SOURCE, '/app/node_modules/kit/row.tsx')).toBeNull();
  });

  it('keys the module cache of Vitest on what a module becomes', () => {
    const define = vi.fn();

    kromaBoundStyles({ repoRoot }).configureVitest({ defineCacheKeyGenerator: define });

    const [keyOf] = define.mock.calls[0] ?? [];
    expect(keyOf({ id: FILE, sourceCode: SOURCE })).toContain('useKitStyles(s)');
    expect(keyOf({ id: FILE, sourceCode: '' })).toBe('kroma-bound-styles:');
  });
});
