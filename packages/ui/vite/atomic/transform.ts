// The rewrite: a module's static style declarations become the compiled leaves
// the runtime registers, and the rules those leaves need are handed back for
// the sheet. A leaf the evaluator cannot read stays as written and resolves at
// runtime, so a module is never rejected, only left partly compiled.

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

const PREFILTER = /\b(styles|style|sv)\s*\(|\bsvFor\b|<Box\b/;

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

function read({ code, file, loader }: TransformInput): Rewrite | null {
  const program = parseModule(code, file);
  const scope = scopeOf(program, file);
  const bindings = kitBindings(scope);
  const boxes = boxLocals(scope);
  if (bindings.size === 0 && boxes.size === 0) {
    return null;
  }
  const rewrite = new Rewrite(code, scope, loader);
  walk(program.body, (node) => {
    if (node.type === 'CallExpression') {
      visitCall(node, bindings, rewrite);
    } else if (node.type === 'JSXOpeningElement' && boxes.size > 0) {
      rewrite.box(node, boxes);
    }
  });
  return rewrite;
}

/** Rewrites `code`, or returns null when it declares nothing to compile. */
export function transformModule(input: TransformInput): TransformResult | null {
  const rewrite = PREFILTER.test(input.code) ? read(input) : null;
  if (!rewrite) {
    return null;
  }
  const { skipped } = rewrite;
  if (!rewrite.isEmpty) {
    const compiled = rewrite.edits.length + rewrite.boxes.length;
    return { ...emitModule(input, rewrite), compiled, skipped };
  }
  return skipped.length === 0 ? null : { code: null, map: null, rules: [], compiled: 0, skipped };
}
