import { transformAsync } from '@babel/core';
import blockScoping from '@babel/plugin-transform-block-scoping';
import { NATIVE_ENTRY } from '@kromatv/module-sdk/shared';
import type { Plugin, Rolldown } from 'vite';

const STYLESHEET = /\.css$/;

/** `code` with `let` and `const` lowered to `var`, each loop iteration keeping
 *  its own copy of a binding a closure captures: Hermes compiles a script it is
 *  handed at run time without ES6 block scoping. Throws on anything that does
 *  not parse as a plain script. */
export async function lowerBlockScoping(code: string): Promise<string> {
  const lowered = await transformAsync(code, {
    filename: NATIVE_ENTRY,
    babelrc: false,
    configFile: false,
    sourceType: 'script',
    compact: false,
    plugins: [blockScoping],
  });
  if (!lowered?.code) {
    throw new Error(`${NATIVE_ENTRY}: the block-scoping pass produced nothing`);
  }
  return lowered.code;
}

/** What `nativeProblem` reads of a file the build emitted. */
export interface Emitted {
  type: string;
  imports?: readonly string[];
  dynamicImports?: readonly string[];
}

function importsOf(entry: Emitted): string[] {
  const all = [...(entry.imports ?? []), ...(entry.dynamicImports ?? [])];
  return all.filter((file) => file !== NATIVE_ENTRY);
}

/** Why `bundle` is not one self-contained `NATIVE_ENTRY`, or `null` when it is. */
export function nativeProblem(bundle: Readonly<Record<string, Emitted>>): string | null {
  const entry = bundle[NATIVE_ENTRY];
  if (entry?.type !== 'chunk') {
    return `the native build emitted no ${NATIVE_ENTRY}`;
  }
  const others = Object.keys(bundle).filter((name) => name !== NATIVE_ENTRY);
  if (others.length > 0) {
    return `${NATIVE_ENTRY} must be the only file of the native build, not beside ${others.join(', ')}`;
  }
  const imported = importsOf(entry);
  if (imported.length > 0) {
    return `${NATIVE_ENTRY} imports ${imported.join(', ')}, which a native host cannot load`;
  }
  return null;
}

function dropStylesheets(bundle: Rolldown.OutputBundle): void {
  for (const name of Object.keys(bundle).filter((file) => STYLESHEET.test(file))) {
    Reflect.deleteProperty(bundle, name);
  }
}

/**
 * The plugin a native build of a module frontend adds after `kromaRemote`'s:
 * it lowers block scoping in the one chunk, leaves out any stylesheet, and
 * fails the build when the output is anything but one `NATIVE_ENTRY` that
 * imports nothing.
 */
export function kromaNative(): Plugin {
  return {
    name: 'kroma-remote:native',
    enforce: 'post',
    async renderChunk(code) {
      return { code: await lowerBlockScoping(code), map: null };
    },
    generateBundle(_options, bundle) {
      dropStylesheets(bundle);
      const problem = nativeProblem(bundle);
      if (problem) {
        this.error(problem);
      }
    },
  };
}
