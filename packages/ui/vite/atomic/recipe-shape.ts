// Reading a recipe's config as written: which nodes are its layers, and which
// of its slots are styles rather than a component's props.

import { child, children, elements, nameOf, type Node, optional } from './ast.ts';
import { Unstatic } from './unstatic.ts';

/** The named members of an object literal, in source order. */
export function properties(object: Node): Map<string, Node> {
  const out = new Map<string, Node>();
  for (const property of children(object, 'properties')) {
    if (property.type === 'Property' && !property.computed) {
      out.set(nameOf(child(property, 'key')), child(property, 'value'));
    }
  }
  return out;
}

export interface RecipeLayers {
  /** `base` recipes have one unnamed slot, `root`; slotted ones name theirs. */
  readonly flat: boolean;
  readonly slots: readonly string[];
  /** Every layer: the base or the slots, each variant option, each compound
   *  rule's style. */
  readonly layers: readonly Node[];
}

function inline(node: Node | null | undefined, type: string, reason: string): Node {
  if (node?.type !== type) {
    throw new Unstatic(reason);
  }
  return node;
}

function optionNodes(variants: Node | undefined): Node[] {
  if (!variants) {
    return [];
  }
  const groups = properties(inline(variants, 'ObjectExpression', 'variants not written inline'));
  return [...groups.values()].flatMap((group) => {
    const options = inline(group, 'ObjectExpression', 'a variant group not written inline');
    return Array.from(properties(options).values());
  });
}

function compoundNodes(compound: Node | undefined): Node[] {
  if (!compound) {
    return [];
  }
  const rules = inline(compound, 'ArrayExpression', 'compound not written inline');
  return elements(rules, 'elements').map((entry) => {
    const rule = inline(entry, 'ObjectExpression', 'a compound rule not written inline');
    const style = properties(rule).get('style');
    if (!style) {
      throw new Unstatic('a compound rule without style');
    }
    return style;
  });
}

/** The layers of a recipe config, or an {@link Unstatic} saying why it cannot
 *  be read as one. */
export function recipeLayers(config: Node): RecipeLayers {
  const props = properties(inline(config, 'ObjectExpression', 'a recipe not written inline'));
  const base = props.get('base');
  const slots = props.get('slots');
  const roots = base
    ? [base, ...(slots ? [slots] : [])]
    : [inline(slots, 'ObjectExpression', 'a recipe without inline slots')];
  return {
    flat: base !== undefined,
    slots: base ? ['root'] : roots.flatMap((root) => [...properties(root).keys()]),
    layers: [
      ...roots,
      ...optionNodes(props.get('variants')),
      ...compoundNodes(props.get('compound')),
    ],
  };
}

function isStyleDecl(member: Node): boolean {
  const written = optional(member, 'typeAnnotation');
  const type = written && optional(written, 'typeAnnotation');
  return type?.type === 'TSTypeReference' && child(type, 'typeName').name === 'StyleDecl';
}

/**
 * The slots `svFor<{ root: StyleDecl; icon: IconProps }>()` declares as styles;
 * a slot typed as anything else feeds a component's props and stays as
 * written. Null when the type is not an inline literal the reader can see.
 */
export function styleSlotsOf(typeArguments: Node | null): Set<string> | null {
  const [literal] = typeArguments ? children(typeArguments, 'params') : [];
  if (literal?.type !== 'TSTypeLiteral') {
    return null;
  }
  const styled = children(literal, 'members').filter(
    (member) => member.type === 'TSPropertySignature' && !member.computed && isStyleDecl(member),
  );
  return new Set(styled.map((member) => nameOf(child(member, 'key'))));
}
