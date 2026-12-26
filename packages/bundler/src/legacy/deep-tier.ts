// For Chromium 47 (Tizen 3.0, the 2017 sets), on the emitted files. Babel is the only transpiler
// here that reaches it: esbuild refuses to lower block scoping. The class transform is stated
// because the bundle is sloppy mode, where `class` is Chromium 49 and not the 42 preset-env
// assumes.

import { readFileSync, writeFileSync } from 'node:fs';
import { type TransformOptions, transformAsync } from '@babel/core';
// @ts-expect-error -- untyped package
import transformArrows from '@babel/plugin-transform-arrow-functions';
// @ts-expect-error -- untyped package
import transformClasses from '@babel/plugin-transform-classes';
// @ts-expect-error -- untyped package
import presetEnv from '@babel/preset-env';
import { parse } from 'acorn';
// @ts-expect-error -- untyped package
import polyfillCorejs3 from 'babel-plugin-polyfill-corejs3';
import { build } from 'esbuild';
import { walkTree } from './ast-walk.ts';

const COREJS = '3.40';

// Modules, not names: babel resolves a name from the current directory, which is the shell's.
async function babelPass(path: string, passes: Pick<TransformOptions, 'plugins' | 'presets'>) {
  const lowered = await transformAsync(readFileSync(path, 'utf8'), {
    filename: path,
    babelrc: false,
    configFile: false,
    compact: true,
    sourceMaps: false,
    ...passes,
  });
  if (!lowered?.code) {
    throw new Error(`deep-tier: babel produced no output for ${path}`);
  }
  writeFileSync(path, lowered.code);
}

async function bundleInPlace(path: string, minify: boolean): Promise<void> {
  await build({
    entryPoints: [path],
    outfile: path,
    allowOverwrite: true,
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2015',
    minify,
    legalComments: 'none',
    logLevel: 'silent',
  });
}

/**
 * Replaces a wholesale `core-js/stable` in `path` with only the modules the
 * finished bundle reaches, for `chrome`. Leaves `minify` off when a lowering
 * pass still has to read the result.
 *
 * It has to run here, on the bundle, rather than as a plugin during it: usage
 * detection only sees what it is pointed at, and pointed at source it would miss
 * every dependency. `core-js/stable` is the library's whole surface, 213 kB, of
 * which the TV bundles reach about forty modules.
 */
export async function trimCorejs(path: string, chrome: number, minify = true): Promise<void> {
  const polyfill = { method: 'usage-global', version: COREJS, targets: { chrome } };
  await babelPass(path, { plugins: [[polyfillCorejs3, polyfill]] });
  // The polyfills come in as `require`s only a bundler resolves.
  await bundleInPlace(path, minify);
}

/**
 * Lowers `path` in place to `chrome`, the tier's Chromium floor.
 *
 * With `polyfill`, core-js is trimmed first, and the order is what makes that
 * correct: the modules it pulls in are themselves written in `let` and `const`,
 * so they have to be in the file BEFORE the lowering pass rather than after it,
 * or they reach a 2017 engine untouched and the guard fails the build.
 */
export async function lowerJs(
  path: string,
  chrome: number,
  { polyfill = false }: { polyfill?: boolean } = {},
): Promise<void> {
  if (polyfill) {
    await trimCorejs(path, chrome, false);
  }

  await babelPass(path, {
    plugins: [transformClasses, transformArrows],
    presets: [[presetEnv, { targets: { chrome: String(chrome) }, modules: false }]],
  });
  if (polyfill) {
    await bundleInPlace(path, true);
  }
}

const ABOVE_FLOOR: ReadonlyMap<string, string> = new Map([
  ['ClassDeclaration', 'class'],
  ['ClassExpression', 'class'],
  ['ObjectPattern', 'destructuring'],
  ['ArrayPattern', 'destructuring'],
  ['AssignmentPattern', 'default parameter'],
]);

/** Names the syntax in `code` that Chromium 47 cannot parse, empty when there is
 * none. An AST walk rather than a scan: this bundle carries generated code as
 * string literals (zod writes `const ...` into one), and a regex reads those as
 * real declarations. Everything listed is M49; what M47 does have, and Babel
 * therefore leaves alone, is arrow functions, template literals, generators,
 * for-of, computed keys and shorthand. */
export function syntaxAboveDeepFloor(code: string): string[] {
  const found = new Set<string>();
  const ast = parse(code, {
    ecmaVersion: 2022,
    sourceType: 'script',
    allowReturnOutsideFunction: true,
  });
  walkTree(ast, (node) => {
    const blockScoped = node.type === 'VariableDeclaration' && node.kind !== 'var';
    const named = blockScoped ? `${node.kind} declaration` : ABOVE_FLOOR.get(node.type);
    if (named) {
      found.add(named);
    }
  });
  return [...found];
}
