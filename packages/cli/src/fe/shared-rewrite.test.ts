import { init, parse } from 'es-module-lexer';
import { beforeAll, describe, expect, it } from 'vitest';
import { rewriteShared } from './shared-rewrite';

beforeAll(() => init());

const rewrite = (code: string) => rewriteShared(code, parse(code)[0]);

describe('rewriting the imports of a file', () => {
  it('leaves the ones the bundle carries itself, and numbers only what it rewrites', () => {
    const code = "import { z } from 'zod';\nimport { memo } from 'react';\n";

    const { source, taken } = rewrite(code);

    expect(source?.toString()).toBe(
      'import { __kroma_shared } from "virtual:kroma-shared";\n' +
        "import { z } from 'zod';\n" +
        'const __ks0 = __kroma_shared("react"); const { memo } = __ks0;;\n',
    );
    expect(taken).toEqual(new Map([['react', new Set(['memo'])]]));
  });

  it('hands back no source for a file that takes nothing from the host', () => {
    expect(rewrite("import { z } from 'zod';")).toEqual({ source: null, taken: new Map() });
  });

  it('refuses a statement written without a space around from, naming it', () => {
    expect(() => rewrite('import{memo}from"react";')).toThrow(
      'cannot rewrite: import{memo}from"react"',
    );
  });
});
