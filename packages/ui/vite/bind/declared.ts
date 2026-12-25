// What a module can read a style from: the sets and recipes it declares at its
// top level, and the ones it imports from another file of the workspace.

import { child, nameOf, type Node } from '../atomic/ast.ts';
import type { ModuleLoader, ModuleScope } from '../atomic/module-scope.ts';
import { Unstatic } from '../atomic/unstatic.ts';

const KIT_SOURCES: ReadonlySet<string> = new Set([
  '#ui/core',
  '#ui/core/styles',
  '#ui/core/recipe',
  '@kromatv/ui/kit',
  '@kromatv/ui',
]);

/** The hook that binds what each of the kit's makers returns. */
const HOOKS = { styles: 'useStyles', sv: 'useSv', svFor: 'useSv' } as const;

export type Hook = (typeof HOOKS)[keyof typeof HOOKS];

const IS_HOOK = /^use[A-Z]/;

const isMaker = (name: string): name is keyof typeof HOOKS => Object.hasOwn(HOOKS, name);

const callee = (node: Node | null) =>
  node?.type === 'CallExpression' ? child(node, 'callee') : null;

/** The hook a declaration's initialiser needs, or null for one that is neither a
 *  set of styles nor a recipe. */
export function hookOf(init: Node, scope: ModuleScope): Hook | null {
  const called = callee(init);
  const maker = callee(called) ?? called;
  const binding = maker?.type === 'Identifier' ? scope.imports.get(nameOf(maker)) : undefined;
  return binding && KIT_SOURCES.has(binding.source) && isMaker(binding.imported)
    ? HOOKS[binding.imported]
    : null;
}

const followed = new WeakMap<ModuleScope, Map<string, Hook | null>>();

function exportedHook(file: string, name: string, loader: ModuleLoader): Hook | null {
  try {
    const { init, scope } = loader.exportOf(file, name, 0);
    return hookOf(init, scope);
  } catch (error) {
    if (error instanceof Unstatic) {
      return null;
    }
    throw error;
  }
}

function importedHook(name: string, scope: ModuleScope, loader: ModuleLoader): Hook | null {
  const binding = scope.imports.get(name);
  const file = binding && !IS_HOOK.test(name) ? loader.resolve(binding.source, scope.file) : null;
  if (!binding || !file) {
    return null;
  }
  const door = loader.scope(file);
  const known = followed.get(door) ?? new Map<string, Hook | null>();
  followed.set(door, known);
  const hook = known.get(binding.imported) ?? exportedHook(file, binding.imported, loader);
  known.set(binding.imported, hook);
  return hook;
}

/** Which hook binds `name` in this module, or null for a name that is no style. */
export function boundBy(name: string, scope: ModuleScope, loader: ModuleLoader): Hook | null {
  const init = scope.consts.get(name);
  return init ? hookOf(init, scope) : importedHook(name, scope, loader);
}
