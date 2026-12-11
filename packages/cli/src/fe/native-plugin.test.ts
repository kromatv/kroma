import { compileFunction } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { lowerBlockScoping, nativeProblem } from './native-plugin';

const LEXICAL = /\b(?:let|const)\b/;

function run(source: string): unknown {
  const module = { exports: {} };
  compileFunction(source, ['module', 'exports'])(module, module.exports);
  return module.exports;
}

describe('lowerBlockScoping', () => {
  it('leaves no let or const, and every closure still sees its own iteration', async () => {
    const source = [
      'var seen = [];',
      'for (const n of [1, 2, 3]) {',
      '  const doubled = n * 2;',
      '  seen.push(() => doubled);',
      '}',
      'for (let i = 0; i < 2; i++) {',
      '  seen.push(() => i);',
      '}',
      'module.exports = seen.map((read) => read());',
    ].join('\n');

    const lowered = await lowerBlockScoping(source);

    expect(lowered).not.toMatch(LEXICAL);
    expect(run(lowered)).toEqual([2, 4, 6, 0, 1]);
  });

  it('refuses a module, which no host evaluates as a script', async () => {
    await expect(lowerBlockScoping("import x from 'y';\nx();")).rejects.toThrow(/import/);
  });
});

describe('nativeProblem', () => {
  it('passes one chunk whose inlined dynamic imports name only itself', () => {
    const bundle = { 'native.js': { type: 'chunk', imports: [], dynamicImports: ['native.js'] } };

    expect(nativeProblem(bundle)).toBeNull();
  });

  it('fails a build that emitted no native entry', () => {
    expect(nativeProblem({ 'style.css': { type: 'asset' } })).toMatch(/emitted no native\.js/);
  });

  it('fails a native entry with another file beside it', () => {
    const bundle = {
      'native.js': { type: 'chunk', imports: [], dynamicImports: [] },
      'page-1a2b.js': { type: 'chunk', imports: [], dynamicImports: [] },
    };

    expect(nativeProblem(bundle)).toMatch(/not beside page-1a2b\.js/);
  });

  it('fails a native entry that still imports something', () => {
    const bundle = {
      'native.js': { type: 'chunk', imports: ['virtual:kroma-shared:react'], dynamicImports: [] },
    };

    expect(nativeProblem(bundle)).toMatch(/imports virtual:kroma-shared:react/);
  });
});
