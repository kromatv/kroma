// Where a module's functions read its top-level names, and the component or the
// hook each read belongs to.

import { child, children, isNode, nameOf, type Node, optional } from '../atomic/ast.ts';

export interface Read {
  readonly name: string;
  readonly node: Node;
  /** The component or the hook that reads it. */
  readonly host: Node;
  /** What the read is for: a call, a member, the short form of a property. */
  readonly parent: Node;
  /** The dependencies of the `useMemo` or the effect it is read in. */
  readonly dependencies: Node | null;
}

const HOST = /^(?:[A-Z]|use[A-Z])/;

const WRAPPERS: ReadonlySet<string> = new Set(['memo', 'forwardRef', 'createCallable']);

const WITH_DEPENDENCIES: ReadonlySet<string> = new Set([
  'useMemo',
  'useCallback',
  'useEffect',
  'useLayoutEffect',
  'useInsertionEffect',
  'useImperativeHandle',
]);

const TYPES: ReadonlySet<string> = new Set([
  'typeAnnotation',
  'typeArguments',
  'typeParameters',
  'returnType',
]);

const EXPRESSIONS: ReadonlySet<string> = new Set([
  'TSAsExpression',
  'TSNonNullExpression',
  'TSSatisfiesExpression',
  'TSInstantiationExpression',
]);

const TRANSPARENT: ReadonlySet<string> = new Set([...EXPRESSIONS, 'ParenthesizedExpression']);

const isFunction = (node: Node) =>
  node.type === 'FunctionDeclaration' ||
  node.type === 'FunctionExpression' ||
  node.type === 'ArrowFunctionExpression';

/** The names a pattern binds. */
function patternNames(pattern: Node): string[] {
  switch (pattern.type) {
    case 'Identifier':
      return [nameOf(pattern)];
    case 'AssignmentPattern':
      return patternNames(child(pattern, 'left'));
    case 'RestElement':
      return patternNames(child(pattern, 'argument'));
    case 'ArrayPattern':
      return children(pattern, 'elements').flatMap(patternNames);
    case 'ObjectPattern':
      return children(pattern, 'properties').flatMap((property) =>
        patternNames(property.type === 'Property' ? child(property, 'value') : property),
      );
    default:
      return [];
  }
}

function statementNames(statement: Node): string[] {
  if (statement.type === 'VariableDeclaration') {
    return children(statement, 'declarations').flatMap((entry) => patternNames(child(entry, 'id')));
  }
  const id = /^(?:Function|Class)Declaration$/.test(statement.type) && optional(statement, 'id');
  return id ? [nameOf(id)] : [];
}

/** The names a node declares for what it holds: a function its parameters, a
 *  block its own statements, a loop its variable, a catch its error. */
function declaredIn(node: Node): string[] {
  if (isFunction(node)) {
    return children(node, 'params').flatMap(patternNames);
  }
  if (node.type === 'BlockStatement') {
    return children(node, 'body').flatMap(statementNames);
  }
  const head = optional(node, 'init') ?? optional(node, 'left') ?? optional(node, 'param');
  return head && /^(?:For|Catch)/.test(node.type)
    ? [...statementNames(head), ...patternNames(head)]
    : [];
}

function calls(node: Node, names: ReadonlySet<string>): boolean {
  if (node.type !== 'CallExpression') {
    return false;
  }
  const callee = child(node, 'callee');
  return names.has(nameOf(callee.type === 'MemberExpression' ? child(callee, 'property') : callee));
}

function dependenciesOf(node: Node): Node | null {
  const last = calls(node, WITH_DEPENDENCIES) ? children(node, 'arguments').at(-1) : null;
  return last?.type === 'ArrayExpression' ? last : null;
}

interface Place {
  readonly host: Node | null;
  /** The name a function written here goes by. */
  readonly called: string | null;
  readonly hidden: ReadonlySet<string>;
  readonly parent: Node;
  readonly dependencies: Node | null;
}

const passesName = (node: Node) =>
  isFunction(node) || TRANSPARENT.has(node.type) || calls(node, WRAPPERS);

function nameHere(node: Node, place: Place): string | null {
  const id = optional(node, 'id') ?? optional(node, 'key');
  if (id) {
    return nameOf(id);
  }
  return passesName(node) ? place.called : null;
}

function enter(node: Node, place: Place): Place {
  const called = nameHere(node, place);
  const hosts = place.host === null && isFunction(node) && called !== null && HOST.test(called);
  const declared = declaredIn(node);
  return {
    host: hosts ? node : place.host,
    called,
    hidden: declared.length === 0 ? place.hidden : new Set([...place.hidden, ...declared]),
    parent: node,
    dependencies: dependenciesOf(node) ?? place.dependencies,
  };
}

const namesNothing = (node: Node, key: string) =>
  TYPES.has(key) || (!node.computed && (key === 'property' || key === 'key'));

function heldBy(node: Node): Node[] {
  return Object.entries(node)
    .filter(([key]) => !namesNothing(node, key))
    .flatMap(([, value]) => value)
    .filter(isNode);
}

/** Every read, inside a component or a hook, of a name the module's top level
 *  binds and `wanted` keeps. A name declared again on the way hides it. */
export function readsOf(body: readonly Node[], wanted: (name: string) => boolean): Read[] {
  const reads: Read[] = [];
  const visit = (node: Node, place: Place): void => {
    if (node.type.startsWith('TS') && !EXPRESSIONS.has(node.type)) {
      return;
    }
    if (node.type !== 'Identifier') {
      const inside = enter(node, place);
      heldBy(node).forEach((held) => visit(held, inside));
      return;
    }
    const name = nameOf(node);
    const { host, hidden, parent, dependencies } = place;
    if (host && !hidden.has(name) && wanted(name)) {
      reads.push({ name, node, host, parent, dependencies });
    }
  };
  const top = { host: null, called: null, hidden: new Set<string>(), dependencies: null };
  for (const statement of body) {
    visit(statement, { ...top, parent: statement });
  }
  return reads;
}
