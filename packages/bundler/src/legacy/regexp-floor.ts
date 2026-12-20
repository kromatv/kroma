import { type AnyNode, type CallExpression, type NewExpression, parse } from 'acorn';
import { walkTree } from './ast-walk.ts';

interface WrittenRegExp {
  pattern: string;
  flags: string;
  literal: boolean;
}

interface RegExpFeature {
  name: string;
  chrome: number;
  mendedByCorejs: boolean;
  used: (regex: WrittenRegExp) => boolean;
}

const FEATURES: readonly RegExpFeature[] = [
  {
    name: 'the y flag',
    chrome: 49,
    mendedByCorejs: true,
    used: ({ flags }) => flags.includes('y'),
  },
  {
    name: 'the u flag',
    chrome: 50,
    mendedByCorejs: false,
    used: ({ flags }) => flags.includes('u'),
  },
  {
    name: 'the s flag',
    chrome: 62,
    mendedByCorejs: true,
    used: ({ flags }) => flags.includes('s'),
  },
  {
    name: 'a lookbehind',
    chrome: 62,
    mendedByCorejs: false,
    used: ({ pattern }) => /\(\?<[=!]/.test(pattern),
  },
  {
    name: 'a named group',
    chrome: 64,
    mendedByCorejs: true,
    used: ({ pattern }) => /\(\?<[^=!]/.test(pattern),
  },
  {
    name: 'a unicode property escape',
    chrome: 64,
    mendedByCorejs: false,
    used: ({ pattern, flags }) => /[uv]/.test(flags) && /\\[Pp]\{/.test(pattern),
  },
  {
    name: 'the d flag',
    chrome: 90,
    mendedByCorejs: false,
    used: ({ flags }) => flags.includes('d'),
  },
  {
    name: 'the v flag',
    chrome: 112,
    mendedByCorejs: false,
    used: ({ flags }) => flags.includes('v'),
  },
];

function constantString(node: AnyNode | undefined): string | undefined {
  return node?.type === 'Literal' && typeof node.value === 'string' ? node.value : undefined;
}

function callsRegExp(node: AnyNode): node is CallExpression | NewExpression {
  if (node.type !== 'CallExpression' && node.type !== 'NewExpression') {
    return false;
  }
  return node.callee.type === 'Identifier' && node.callee.name === 'RegExp';
}

function writtenRegExp(node: AnyNode): WrittenRegExp | undefined {
  if (node.type === 'Literal' && node.regex) {
    return { ...node.regex, literal: true };
  }
  if (!callsRegExp(node)) {
    return undefined;
  }
  const [source, flagsArgument] = node.arguments;
  const pattern = constantString(source);
  const flags = flagsArgument === undefined ? '' : constantString(flagsArgument);
  if (pattern === undefined || flags === undefined) {
    return undefined;
  }
  return { pattern, flags, literal: false };
}

function blocking(regex: WrittenRegExp, chrome: number): RegExpFeature[] {
  return FEATURES.filter(
    (feature) =>
      feature.chrome > chrome && (regex.literal || !feature.mendedByCorejs) && feature.used(regex),
  );
}

/**
 * Names each regex in `code` that an engine of Chromium `chrome` refuses to
 * compile, empty when there is none. Only a regex written out counts: a literal,
 * or a `RegExp` call whose pattern and flags are constant strings, which is what
 * the build leaves of a literal its target cannot parse. A regex built from a
 * variable is compiled only when its caller runs, so it is left alone.
 *
 * In a call, the y and s flags and named groups pass: core-js's `RegExp`
 * constructor carries them on an engine that has none. A literal gets no such
 * help, since the engine has to parse it before any polyfill runs.
 */
export function regExpAboveFloor(code: string, chrome: number): string[] {
  const found = new Set<string>();
  const program = parse(code, {
    ecmaVersion: 'latest',
    sourceType: 'script',
    allowReturnOutsideFunction: true,
  });
  walkTree(program, (node) => {
    const regex = writtenRegExp(node);
    if (!regex) {
      return;
    }
    for (const feature of blocking(regex, chrome)) {
      found.add(
        `/${regex.pattern.slice(0, 60)}/${regex.flags} uses ${feature.name} (Chromium ${feature.chrome})`,
      );
    }
  });
  return [...found];
}
