// A `<Box>`'s shorthand props, compiled the way a `styles()` entry is: the
// element states its layout as attributes, the build resolves them to the
// leaf the runtime would have resolved at every render, and the element wears
// that leaf through its `style` instead.

import { BOX_STYLE_PROPS } from '../../src/core/shorthands.ts';
import { child, children, nameOf, type Node, optional } from './ast.ts';
import { type CompiledLeaf, compileDeclaration } from './declaration.ts';
import type { ModuleScope } from './module-scope.ts';
import { Unstatic } from './unstatic.ts';

const BOX_SOURCES = new Set([
  '#ui/components/atoms/box',
  '#ui/components/atoms',
  '@kromatv/ui/kit',
  '@kromatv/ui',
]);

/** One `<Box>` whose every shorthand prop is known before the app runs. */
export interface BoxLeaf {
  readonly shorthand: readonly Node[];
  readonly style: Node | null;
  readonly nameEnd: number;
  readonly leaf: CompiledLeaf;
}

/** The names this module gives the kit's `<Box>`. */
export function boxLocals(scope: ModuleScope): Set<string> {
  const out = new Set<string>();
  for (const [local, { source, imported }] of scope.imports) {
    if (imported === 'Box' && BOX_SOURCES.has(source)) {
      out.add(local);
    }
  }
  return out;
}

type Read = (node: Node) => unknown;

function attributeName(attribute: Node): string | null {
  if (attribute.type === 'JSXSpreadAttribute') {
    throw new Unstatic('a box with spread props');
  }
  const name = child(attribute, 'name');
  return name.type === 'JSXIdentifier' ? nameOf(name) : null;
}

function styleOf(attribute: Node): Node {
  const value = optional(attribute, 'value');
  if (value?.type !== 'JSXExpressionContainer') {
    throw new Unstatic('a style that is no expression');
  }
  return child(value, 'expression');
}

function attributeValue(attribute: Node, read: Read): unknown {
  const value = optional(attribute, 'value');
  if (!value) {
    return true;
  }
  if (value.type === 'Literal') {
    return value.value;
  }
  if (value.type !== 'JSXExpressionContainer') {
    throw new Unstatic(`a ${value.type} attribute`);
  }
  const expression = child(value, 'expression');
  if (expression.type === 'JSXEmptyExpression') {
    throw new Unstatic('an empty attribute');
  }
  return read(expression);
}

/**
 * The compiled layout of a `<Box>` opening element, its props valued by `read`,
 * or null for one that is not the kit's box or states no shorthand. Throws
 * {@link Unstatic} for one whose layout only a render knows, which then
 * resolves at runtime as written.
 */
export function compileBox(opening: Node, locals: ReadonlySet<string>, read: Read): BoxLeaf | null {
  const name = child(opening, 'name');
  if (name.type !== 'JSXIdentifier' || !locals.has(nameOf(name))) {
    return null;
  }
  const shorthand: Node[] = [];
  const decl: Record<string, unknown> = {};
  let style: Node | null = null;
  for (const attribute of children(opening, 'attributes')) {
    const prop = attributeName(attribute);
    if (prop === 'style') {
      style = styleOf(attribute);
    } else if (prop !== null && BOX_STYLE_PROPS.has(prop)) {
      shorthand.push(attribute);
      decl[prop] = attributeValue(attribute, read);
    }
  }
  if (shorthand.length === 0) {
    return null;
  }
  return { shorthand, style, nameEnd: name.end, leaf: compileDeclaration(decl) };
}
