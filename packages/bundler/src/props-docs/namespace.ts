import type { Expression, Identifier, ObjectLiteralElementLike, Statement } from 'typescript/ast';
import {
  isIdentifier,
  isObjectLiteralExpression,
  isPropertyAssignment,
  isShorthandPropertyAssignment,
  isVariableStatement,
} from 'typescript/ast/is';

/** One part of a compound component: its name, and what it is. */
export interface Part {
  name: string;
  value: Identifier;
}

/** A compound component's name and its parts, in the order it declares them. */
export interface Namespace {
  name: string;
  parts: Part[];
}

/** A compound component's name and the names of its parts. `Namespace` is one;
 * the rule below takes the shape rather than the AST so it can be read - and
 * tested - without a checker. */
interface NamespaceShape {
  name: string;
  parts: readonly { name: string }[];
}

const capitalised = (name: string): boolean => /^[A-Z]/.test(name);

function partOf(property: ObjectLiteralElementLike): Part | null {
  const shorthand = isShorthandPropertyAssignment(property);
  if (!shorthand && !isPropertyAssignment(property)) {
    return null;
  }
  const name = property.name;
  if (!isIdentifier(name) || !capitalised(name.text)) {
    return null;
  }
  if (shorthand) {
    return { name: name.text, value: name };
  }
  return isIdentifier(property.initializer)
    ? { name: name.text, value: property.initializer }
    : null;
}

const isPart = (part: Part | null): part is Part => part !== null;

function partsIn(initializer: Expression | undefined): Part[] {
  if (!initializer || !isObjectLiteralExpression(initializer)) {
    return [];
  }
  const parts = initializer.properties.map(partOf);
  return parts.every(isPart) ? parts : [];
}

/**
 * `const Dialog = { Root, Header, … }` - the parts of a compound component, in
 * the order the namespace declares them. Null for anything else, including the
 * object literals that are lookup tables rather than components: `Root` and
 * `Group: ListGroup` both name a part, and any other property says this is not
 * a namespace.
 */
export function namespaceOf(statement: Statement): Namespace | null {
  if (!isVariableStatement(statement)) {
    return null;
  }
  const [declaration, ...others] = statement.declarationList.declarations;
  const name = declaration?.name;
  if (others.length > 0 || !name || !isIdentifier(name) || !capitalised(name.text)) {
    return null;
  }
  const parts = partsIn(declaration.initializer);
  return parts.length > 0 ? { name: name.text, parts } : null;
}

/**
 * The flat names a compound component's parts already document.
 *
 * `Field = { Root }` renders a function whose props are `FieldRootProps`, so the
 * interface scan emits a `FieldRoot` entry beside the `Field.Root` one - the
 * same component twice, and the panel only ever reads the part. Named after this
 * kit's own convention, `<Namespace><Part>Props`, so a part whose component has
 * a name of its own (`ListRow.Group` is a `<ListGroup>`) keeps its flat entry
 * rather than risking a standalone component being dropped for sharing a name.
 */
export function claimedByParts(namespaces: readonly NamespaceShape[]): Set<string> {
  const names = new Set<string>();
  for (const namespace of namespaces) {
    for (const part of namespace.parts) {
      names.add(`${namespace.name}${part.name}`);
    }
  }
  return names;
}
