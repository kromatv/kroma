import { describe, expect, it } from 'vitest';
import { exprText, parseExpr, refsOf } from './expr.ts';

describe('parseExpr', () => {
  it('reads a primitive, a type name and their optional forms', () => {
    expect(parseExpr('u64')).toEqual({ kind: 'primitive', name: 'u64' });
    expect(parseExpr('Status?')).toEqual({ kind: 'optional', of: { kind: 'ref', name: 'Status' } });
  });

  it('reads lists and maps at any depth', () => {
    expect(parseExpr('{[Status?]}?')).toEqual({
      kind: 'optional',
      of: {
        kind: 'map',
        of: { kind: 'list', of: { kind: 'optional', of: { kind: 'ref', name: 'Status' } } },
      },
    });
  });

  it('refuses text that is not one whole expression', () => {
    for (const text of ['', 'T??', '[string', '{string]', 'string ', 'a-b', '[]', '?']) {
      expect(parseExpr(text)).toBeNull();
    }
  });
});

describe('refsOf', () => {
  it('names the type an expression reaches through its wrappers', () => {
    expect(refsOf({ kind: 'list', of: { kind: 'ref', name: 'Status' } })).toEqual(['Status']);
    expect(refsOf({ kind: 'primitive', name: 'string' })).toEqual([]);
  });
});

describe('exprText', () => {
  it('writes every expression back the way the file spells it', () => {
    const texts = ['string', 'Status', 'Status?', '[u32]', '{json}', '[{Status?}]?'];

    const written = texts.map((text) => {
      const expr = parseExpr(text);
      return expr ? exprText(expr) : null;
    });

    expect(written).toEqual(texts);
  });
});
