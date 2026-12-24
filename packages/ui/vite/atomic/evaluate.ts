// What a declaration is worth before the app runs: a static evaluator over the
// parts of a module a style may be written from. Literals, the module's own
// constants, arithmetic on them, and a constant imported from another file in
// the workspace. Anything else is not static, and says so.

import { child, children, cookedOf, elements, nameOf, type Node } from './ast.ts';
import type { ModuleLoader, ModuleScope } from './module-scope.ts';
import { binary, unary } from './operators.ts';
import { Unstatic } from './unstatic.ts';

const MAX_DEPTH = 200;

const MAX_MODULE_CHAIN = 6;

interface Frame {
  scope: ModuleScope;
  loader: ModuleLoader;
  depth: number;
  chain: number;
}

type Reader = (node: Node, frame: Frame) => unknown;

const literal: Reader = (node) => {
  if (node.regex) {
    throw new Unstatic('a regular expression');
  }
  return node.value;
};

const template: Reader = (node, frame) => {
  const expressions = children(node, 'expressions');
  return children(node, 'quasis')
    .map((quasi, i) => {
      const expression = expressions[i];
      return cookedOf(quasi) + (expression ? String(evaluateIn(expression, frame)) : '');
    })
    .join('');
};

const unaryExpression: Reader = (node, frame) =>
  unary(String(node.operator), evaluateIn(child(node, 'argument'), frame));

const binaryExpression: Reader = (node, frame) =>
  binary(
    String(node.operator),
    evaluateIn(child(node, 'left'), frame),
    evaluateIn(child(node, 'right'), frame),
  );

const logical: Reader = (node, frame) => {
  const left = evaluateIn(child(node, 'left'), frame);
  const right = () => evaluateIn(child(node, 'right'), frame);
  if (node.operator === '??') {
    return left ?? right();
  }
  if (node.operator === '||') {
    return left || right();
  }
  return left && right();
};

const conditional: Reader = (node, frame) =>
  evaluateIn(
    child(node, evaluateIn(child(node, 'test'), frame) ? 'consequent' : 'alternate'),
    frame,
  );

const array: Reader = (node, frame) =>
  elements(node, 'elements').flatMap((element) => {
    if (element?.type !== 'SpreadElement') {
      return [element && evaluateIn(element, frame)];
    }
    const spread = evaluateIn(child(element, 'argument'), frame);
    if (!Array.isArray(spread)) {
      throw new Unstatic('a spread of a non-array');
    }
    return spread;
  });

function keyOf(node: Node, key: string, frame: Frame): string {
  const name = child(node, key);
  return node.computed ? String(evaluateIn(name, frame)) : nameOf(name);
}

function spreadInto(out: Record<string, unknown>, node: Node, frame: Frame): void {
  const spread = evaluateIn(child(node, 'argument'), frame);
  if (typeof spread !== 'object' || spread === null) {
    throw new Unstatic('a spread of a non-object');
  }
  Object.assign(out, spread);
}

const object: Reader = (node, frame) => {
  const out: Record<string, unknown> = {};
  for (const property of children(node, 'properties')) {
    if (property.type === 'SpreadElement') {
      spreadInto(out, property, frame);
    } else if (property.type === 'Property' && property.kind === 'init') {
      out[keyOf(property, 'key', frame)] = evaluateIn(child(property, 'value'), frame);
    } else {
      throw new Unstatic(`a ${property.type} member`);
    }
  }
  return out;
};

function imported(name: string, frame: Frame): unknown {
  const binding = frame.scope.imports.get(name);
  if (!binding) {
    throw new Unstatic(`the binding ${name}`);
  }
  const target = frame.loader.resolve(binding.source, frame.scope.file);
  if (!target) {
    throw new Unstatic(`${name} from ${binding.source}`);
  }
  if (frame.chain >= MAX_MODULE_CHAIN) {
    throw new Unstatic(`${name}: too many modules deep`);
  }
  const chain = frame.chain + 1;
  const { init, scope } = frame.loader.exportOf(target, binding.imported, chain);
  return evaluateIn(init, { scope, loader: frame.loader, depth: frame.depth + 1, chain });
}

const identifier: Reader = (node, frame) => {
  const name = nameOf(node);
  if (name === 'undefined') {
    return undefined;
  }
  const local = frame.scope.consts.get(name);
  return local ? evaluateIn(local, { ...frame, depth: frame.depth + 1 }) : imported(name, frame);
};

const member: Reader = (node, frame) => {
  const target = evaluateIn(child(node, 'object'), frame);
  const key = keyOf(node, 'property', frame);
  if (typeof target !== 'object' || target === null) {
    throw new Unstatic(`a member of ${typeof target}`);
  }
  return Reflect.get(target, key);
};

function calleeName(callee: Node): string {
  if (callee.type === 'Identifier') {
    return nameOf(callee);
  }
  if (callee.type === 'MemberExpression' && !callee.computed) {
    return `${calleeName(child(callee, 'object'))}.${nameOf(child(callee, 'property'))}`;
  }
  return callee.type;
}

const call: Reader = (node, frame) => {
  const callee = child(node, 'callee');
  const name = calleeName(callee);
  const [argument] = children(node, 'arguments');
  if (name === 'Object.freeze' && argument) {
    return evaluateIn(argument, frame);
  }
  if (name.endsWith('.join')) {
    const list = evaluateIn(child(callee, 'object'), frame);
    const separator = argument ? evaluateIn(argument, frame) : ',';
    if (Array.isArray(list)) {
      return list.join(String(separator));
    }
  }
  throw new Unstatic(`a call to ${name}`);
};

const wrapped: Reader = (node, frame) => evaluateIn(child(node, 'expression'), frame);

const READERS = new Map<string, Reader>([
  ['Literal', literal],
  ['TemplateLiteral', template],
  ['UnaryExpression', unaryExpression],
  ['BinaryExpression', binaryExpression],
  ['LogicalExpression', logical],
  ['ConditionalExpression', conditional],
  ['ArrayExpression', array],
  ['ObjectExpression', object],
  ['TSAsExpression', wrapped],
  ['TSSatisfiesExpression', wrapped],
  ['TSNonNullExpression', wrapped],
  ['TSTypeAssertion', wrapped],
  ['ParenthesizedExpression', wrapped],
  ['Identifier', identifier],
  ['MemberExpression', member],
  ['CallExpression', call],
]);

function evaluateIn(node: Node, frame: Frame): unknown {
  if (frame.depth > MAX_DEPTH) {
    throw new Unstatic('a value nested too deep');
  }
  const read = READERS.get(node.type);
  if (!read) {
    throw new Unstatic(`a ${node.type}`);
  }
  return read(node, frame);
}

/** The value of `node` in `scope`, or an {@link Unstatic} saying why it has none. */
export function evaluate(node: Node, scope: ModuleScope, loader: ModuleLoader): unknown {
  return evaluateIn(node, { scope, loader, depth: 0, chain: 0 });
}
