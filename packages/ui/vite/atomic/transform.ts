// The rewrite: a module's static style declarations become the compiled leaves
// the runtime registers, and the rules those leaves need are handed back for
// the sheet. A leaf the evaluator cannot read stays as written and resolves at
// runtime, so a module is never rejected, only left partly compiled.

import { type BoundRead, boundReads } from '../bind/bind.ts';
import { child, children, isNode, nameOf, type Node, optional } from './ast.ts';
import { boxLocals } from './box-props.ts';
import { type EmitInput, type EmittedModule, emitModule } from './emit.ts';
import { type ModuleLoader, type ModuleScope, parseModule, scopeOf } from './module-scope.ts';
import { styleSlotsOf } from './recipe-shape.ts';
import { Rewrite, type Skip } from './rewrite.ts';

const KIT_SOURCES = new Set([
  '#ui/core',
  '#ui/core/styles',
  '#ui/core/recipe',
  '@kromatv/ui/kit',
  '@kromatv/ui',
]);

const APIS: ReadonlySet<string> = new Set(['styles', 'style', 'sv', 'svFor']);

const PREFILTER = /[sS]tyle|\bsv(?:For)?\b|<Box\b/;

export interface TransformResult {
  /** Null when nothing compiled: the module is left as written, and `skipped` says why. */
  readonly code: string | null;
  readonly map: EmittedModule['map'] | null;
  readonly rules: EmittedModule['rules'];
  readonly compiled: number;
  readonly skipped: readonly Skip[];
}

export interface TransformInput extends EmitInput {
  loader: ModuleLoader;
}

/** The kit's API each local name stands for in this module. */
type Bindings = ReadonlyMap<string, string>;

function kitBindings(scope: ModuleScope): Bindings {
  const out = new Map<string, string>();
  for (const [local, { source, imported }] of scope.imports) {
    if (KIT_SOURCES.has(source) && APIS.has(imported)) {
      out.set(local, imported);
    }
  }
  return out;
}

function walk(value: unknown, visit: (node: Node) => void): void {
  if (typeof value !== 'object' || value === null) {
    return;
  }
  if (isNode(value)) {
    visit(value);
  }
  for (const inner of Object.values(value)) {
    walk(inner, visit);
  }
}

function apiOf(callee: Node | null, bindings: Bindings): string | undefined {
  return callee?.type === 'Identifier' ? bindings.get(nameOf(callee)) : undefined;
}

function visitSvFor(curried: Node, config: Node, rewrite: Rewrite): void {
  const styled = styleSlotsOf(optional(curried, 'typeArguments'));
  if (styled) {
    rewrite.recipe(config, styled);
  } else {
    rewrite.skip(curried, 'svFor without an inline slot type');
  }
}

function visitCall(node: Node, bindings: Bindings, rewrite: Rewrite): void {
  const [argument, ...others] = children(node, 'arguments');
  if (!argument || others.length > 0) {
    return;
  }
  const callee = child(node, 'callee');
  const api = apiOf(callee, bindings);
  if (api === 'styles' && argument.type === 'ObjectExpression') {
    rewrite.set(argument);
  } else if (api === 'style') {
    rewrite.single(argument);
  } else if (api === 'sv') {
    rewrite.recipe(argument);
  } else if (apiOf(optional(callee, 'callee'), bindings) === 'svFor') {
    visitSvFor(callee, argument, rewrite);
  }
}

/** The top-level names whose every layer the build compiled: they paint the
 *  same under every styling root, so no component has to bind them. */
function compiledWhole(scope: ModuleScope, rewrite: Rewrite): Set<string> {
  const whole = [...scope.consts].filter(([, init]) => {
    const [argument] = init.type === 'CallExpression' ? children(init, 'arguments') : [];
    return argument && rewrite.whole.has(argument);
  });
  return new Set(whole.map(([name]) => name));
}

interface Reading {
  readonly rewrite: Rewrite;
  readonly bound: readonly BoundRead[];
}

const NONE: ReadonlySet<string> = new Set();

function read({ code, file, loader, inject }: TransformInput): Reading {
  const { body } = parseModule(code, file);
  const scope = scopeOf({ body }, file);
  const bindings = kitBindings(scope);
  const boxes = boxLocals(scope);
  const rewrite = new Rewrite(code, scope, loader);
  if (bindings.size > 0 || boxes.size > 0) {
    walk(body, (node) => {
      if (node.type === 'CallExpression') {
        visitCall(node, bindings, rewrite);
      } else if (node.type === 'JSXOpeningElement' && boxes.size > 0) {
        rewrite.box(node, boxes);
      }
    });
  }
  // A dev server's style can change under the component that reads it.
  const fixed = inject ? NONE : compiledWhole(scope, rewrite);
  return { rewrite, bound: boundReads({ body, scope, loader, fixed }) };
}

/** Rewrites `code`, or returns null when it declares and reads nothing to
 *  compile or to bind. */
export function transformModule(input: TransformInput): TransformResult | null {
  if (!PREFILTER.test(input.code)) {
    return null;
  }
  const { rewrite, bound } = read(input);
  const { skipped } = rewrite;
  if (!rewrite.isEmpty || bound.length > 0) {
    const compiled = rewrite.edits.length + rewrite.boxes.length;
    return { ...emitModule(input, rewrite, bound), compiled, skipped };
  }
  return skipped.length === 0 ? null : { code: null, map: null, rules: [], compiled: 0, skipped };
}
