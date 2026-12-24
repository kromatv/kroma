import { defineRule } from '../define-rule.mjs';

const KIT = /^(?:#ui\/core(?:\/(?:styles|recipe))?|@kromatv\/ui(?:\/kit)?)$/;
const MAKERS = new Set(['styles', 'sv', 'svFor']);
const BINDERS = new Set(['useStyles', 'useSv', 'resolveStyles']);
const WRAPPERS = new Set(['memo', 'forwardRef', 'createCallable']);
const TRANSPARENT = /^(?:TS\w+Expression|ParenthesizedExpression)$/;
const HOST = /^(?:[A-Z]|use[A-Z])/;

const nameOf = (node) => node?.property?.name ?? node?.name;

function variableOf(context, identifier) {
  for (let scope = context.sourceCode.getScope(identifier); scope; scope = scope.upper) {
    const variable = scope.set.get(identifier.name);
    if (variable) {
      return variable;
    }
  }
  return null;
}

const callee = (node) => (node?.type === 'CallExpression' ? node.callee : null);

function kitImport(context, identifier) {
  const definition = variableOf(context, identifier)?.defs[0];
  const imported = definition?.type === 'ImportBinding' ? definition : null;
  return KIT.test(imported?.parent.source.value ?? '') ? nameOf(imported.node.imported) : null;
}

function makerOf(context, init) {
  const called = callee(init);
  const maker = callee(called) ?? called;
  const name = maker?.type === 'Identifier' ? kitImport(context, maker) : null;
  return MAKERS.has(name) ? name : null;
}

const passesName = (node) =>
  TRANSPARENT.test(node.type) ||
  (node.type === 'CallExpression' && WRAPPERS.has(nameOf(node.callee)));

function calledName(fn) {
  let node = fn;
  while (!node.id && passesName(node.parent)) {
    node = node.parent;
  }
  const named = node.id ? node : node.parent;
  return (named.id ?? named.key)?.name ?? '';
}

const isParameterOf = (fn, node) =>
  fn.params.some((param) => param.range[0] <= node.range[0] && node.range[1] <= param.range[1]);

const isFunction = (node) => /Function(?:Declaration|Expression)$/.test(node.type);

function hostOf(identifier) {
  let host = null;
  for (let node = identifier.parent; node; node = node.parent) {
    if (isFunction(node) && HOST.test(calledName(node))) {
      host = node;
    }
  }
  return host;
}

function isLeftAlone({ parent }, maker) {
  if (parent.type === 'TSTypeQuery' || parent.type === 'ExportSpecifier') {
    return true;
  }
  if (parent.type === 'CallExpression' && BINDERS.has(nameOf(parent.callee))) {
    return true;
  }
  return maker !== 'styles' && parent.type !== 'CallExpression';
}

function isBound(identifier, maker) {
  const calls = maker === 'styles' || identifier.parent.callee === identifier;
  const host = calls ? hostOf(identifier) : null;
  return !calls || (host !== null && !isParameterOf(host, identifier));
}

export default defineRule(
  'styles-read-in-component',
  {
    description:
      'A set of styles or a recipe is read inside a component or a hook, where the build binds it to the styling root.',
    why: 'The build writes the hook that binds a style, so it follows the theme and the breakpoints around the component. A plain function, a module constant and the default of a parameter have no hook to write, and paint with the default KROMA theme at the base breakpoint whatever root they are shown in.',
    scope:
      'Every use of a top-level const made by styles(), sv() or svFor() of the kit in the same file: any read of a set, and each call of a recipe. A component is a function whose name starts with a capital, a hook one named use*, both read through memo, forwardRef and createCallable.',
    repair:
      'Read the style in the component and pass it to the helper (rowOf(s.row)), or make the helper a component or a hook. For a parameter, leave the default out and write the fallback in the body (style ?? s.row). A shared constant that names no token and no breakpoint, such as a cursor or a z-index, is one style({ ... }) of its own.',
    exceptions:
      'useStyles(set), useSv(recipe) and resolveStyles(set, scope) bind by hand and are left alone. A set imported from another file is not checked.',
    verification: 'Run bun run lint and bun run --cwd packages/lint-rules test.',
    invalid: [
      "import { styles } from '@kromatv/ui/kit'; const s = styles({ row: { p: 4 } }); const rowOf = (on) => [s.row, on];",
    ],
    valid: [
      "import { styles } from '@kromatv/ui/kit'; const s = styles({ row: { p: 4 } }); const Row = () => <Box style={s.row} />;",
    ],
  },
  {
    meta: {
      messages: {
        unbound:
          "'{{name}}' is read outside a component or a hook, so it keeps the default theme and the base breakpoint. Read it in the component and pass the style in, or write a constant that names no token as style({ ... }). Run bun run --cwd packages/lint-rules rules styles-read-in-component.",
      },
    },
    create(context) {
      const check = (declarator) => {
        const maker = makerOf(context, declarator.init);
        const [variable] = maker ? context.sourceCode.getDeclaredVariables(declarator) : [];
        for (const { identifier, init } of variable?.references ?? []) {
          if (!init && !isLeftAlone(identifier, maker) && !isBound(identifier, maker)) {
            const data = { name: identifier.name };
            context.report({ node: identifier, messageId: 'unbound', data });
          }
        }
      };
      return {
        'Program > VariableDeclaration > VariableDeclarator': check,
        'Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator': check,
      };
    },
  },
);
