import { compileFunction } from 'node:vm';
import type { Plugin } from 'vite';
import { describe, expect, it } from 'vitest';
import { kromaNative, lowerBlockScoping, nativeProblem } from './native-plugin';

const LEXICAL = /\b(?:let|const)\b/;

type Finish = (bundle: Record<string, unknown>) => string[];

function finishOf(plugin: Plugin): Finish {
  const hook = plugin.generateBundle;
  if (typeof hook !== 'function') {
    throw new Error('the plugin has no generateBundle');
  }
  return (bundle) => {
    const errors: string[] = [];
    const context = { error: (message: string) => errors.push(message) };
    Reflect.apply(hook, context, [{}, bundle, true]);
    return errors;
  };
}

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

  it('refuses an empty chunk', async () => {
    await expect(lowerBlockScoping('')).rejects.toThrow(/produced nothing/);
  });
});

describe('kromaNative', () => {
  const finish = finishOf(kromaNative());

  it('leaves the stylesheets out and accepts the one native entry', () => {
    const bundle = {
      'native.js': { type: 'chunk', imports: [], dynamicImports: [] },
      'style-1a2b.css': { type: 'asset' },
    };

    const errors = finish(bundle);

    expect(errors).toEqual([]);
    expect(Object.keys(bundle)).toEqual(['native.js']);
  });

  it('fails the build when the output is not one native entry', () => {
    expect(finish({ 'page.js': { type: 'chunk', imports: [], dynamicImports: [] } })).toEqual([
      'the native build emitted no native.js',
    ]);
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
