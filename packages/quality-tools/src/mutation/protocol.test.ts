import { describe, expect, it } from 'vitest';
import { parseRequest } from './protocol';

describe('parseRequest', () => {
  it('reads a request to pick the tests of a file', () => {
    expect(parseRequest('{"op":"select","file":"/repo/a.ts"}')).toEqual({
      op: 'select',
      file: '/repo/a.ts',
    });
  });

  it('reads a mutant, and a restore that carries no text', () => {
    const mutant = '{"op":"run","file":"/repo/a.ts","text":"x","tests":["/repo/a.test.ts"]}';
    const restore = '{"op":"run","file":"/repo/a.ts","text":null,"tests":[]}';

    expect(parseRequest(mutant)).toMatchObject({ text: 'x', tests: ['/repo/a.test.ts'] });
    expect(parseRequest(restore)).toMatchObject({ text: null, tests: [] });
  });

  it('refuses a request the engine does not answer', () => {
    expect(() => parseRequest('{"op":"exit"}')).toThrow();
    expect(() => parseRequest('{"op":"run","file":"","text":null,"tests":[]}')).toThrow();
  });

  it('refuses a line over the size limit before parsing it, and parses one at the limit', () => {
    expect(() => parseRequest(' '.repeat(16 * 1024 * 1024 + 1))).toThrow(/over the/);
    expect(() => parseRequest(' '.repeat(16 * 1024 * 1024))).toThrow(SyntaxError);
  });
});
