// The hook a component would write by hand. A style is declared once at the top
// of a file and read where it is worn:
//
//   const s = styles({ row: { row: true, gap: 6 } });
//   function Title() { return <Box style={s.row} />; }
//
// and the component that reads it binds it to the styling root around it, so it
// follows that root's theme and the breakpoints it names:
//
//   function Title() { const s$ = useKitStyles(s); return <Box style={s$.row} />; }

import type { MagicString } from 'magic-string';
import { child, children, nameOf, type Node } from '../atomic/ast.ts';
import type { ModuleLoader, ModuleScope } from '../atomic/module-scope.ts';
import { boundBy, type Hook } from './declared.ts';
import { type Read, readsOf } from './reads.ts';

const LOCAL: Readonly<Record<Hook, string>> = { useStyles: 'useKitStyles', useSv: 'useKitSv' };

const EXPLICIT: ReadonlySet<string> = new Set(['useStyles', 'useSv', 'resolveStyles']);

const KIT_ROOT = '/packages/ui/src/';

interface Module {
  readonly body: readonly Node[];
  readonly scope: ModuleScope;
  readonly loader: ModuleLoader;
  /** The names that paint the same under every root, and are read as they are. */
  readonly fixed: ReadonlySet<string>;
}

/** A read that is bound, and the hook that binds it. */
export interface BoundRead extends Read {
  readonly hook: Hook;
}

const isCallee = ({ node, parent }: Read) =>
  parent.type === 'CallExpression' && child(parent, 'callee') === node;

function isExplicit({ node, parent }: Read): boolean {
  if (parent.type !== 'CallExpression' || !children(parent, 'arguments').includes(node)) {
    return false;
  }
  const callee = child(parent, 'callee');
  return callee.type === 'Identifier' && EXPLICIT.has(nameOf(callee));
}

const isParameter = ({ node, host }: Read) =>
  children(host, 'params').some((param) => param.start <= node.start && node.end <= param.end);

// A name another file declares is looked up there only for the reads a style is
// given: a member of it, or a call.
const TAKES_A_PART = new Set(['MemberExpression', 'VariableDeclarator']);

const isReadAsStyle = (read: Read, { consts }: ModuleScope) =>
  !isParameter(read) &&
  (consts.has(read.name) || TAKES_A_PART.has(read.parent.type) || isCallee(read));

/** The reads of a module that follow the styling root: of a set of styles
 *  whatever is read of it, of a recipe its calls, since a component that is
 *  handed one binds it itself. */
export function boundReads({ body, scope, loader, fixed }: Module): BoundRead[] {
  const hooks = new Map<string, Hook | null>();
  const hookFor = (name: string) => {
    const known = hooks.get(name);
    if (known !== undefined) {
      return known;
    }
    const hook = fixed.has(name) ? null : boundBy(name, scope, loader);
    hooks.set(name, hook);
    return hook;
  };
  const isTopLevel = (name: string) => scope.consts.has(name) || scope.imports.has(name);
  return readsOf(body, isTopLevel).flatMap((read) => {
    const hook = isReadAsStyle(read, scope) ? hookFor(read.name) : null;
    const binds = hook === 'useSv' ? isCallee(read) : !isExplicit(read);
    return hook && binds ? [{ ...read, hook }] : [];
  });
}

const boundName = (name: string) => `${name}$`;

function bindingsOf(reads: readonly BoundRead[]): string {
  const hooks = new Map(reads.map(({ name, hook }) => [name, hook]));
  const bound = [...hooks].map(([name, hook]) => `${boundName(name)} = ${LOCAL[hook]}(${name})`);
  return `const ${bound.join(', ')};`;
}

function writeHooks(s: MagicString, host: Node, hooks: string): void {
  const body = child(host, 'body');
  if (body.type !== 'BlockStatement') {
    s.appendLeft(body.start, `{ ${hooks} return (`);
    s.prependRight(body.end, '); }');
    return;
  }
  const directives = children(body, 'body').filter((statement) => statement.directive);
  s.appendLeft(directives.at(-1)?.end ?? body.start + 1, ` ${hooks}`);
}

// A style that follows the theme changes with it, so whatever is kept between
// two renders and reads one depends on it.
function writeDependencies(s: MagicString, reads: readonly BoundRead[]): void {
  for (const list of new Set(reads.flatMap((read) => read.dependencies ?? []))) {
    const inside = reads.filter((read) => read.dependencies === list);
    const names = [...new Set(inside.map((read) => boundName(read.name)))].join(', ');
    const last = children(list, 'elements').at(-1);
    s.appendLeft(last?.end ?? list.start + 1, last ? `, ${names}` : names);
  }
}

/** Writes the hooks `reads` need into `s`, on the lines the module already has,
 *  and returns the import they take. */
export function writeBindings(s: MagicString, reads: readonly BoundRead[], file: string): string {
  for (const host of new Set(reads.map((read) => read.host))) {
    writeHooks(s, host, bindingsOf(reads.filter((read) => read.host === host)));
  }
  for (const { name, node, parent } of reads) {
    const short = parent.type === 'Property' && parent.shorthand === true;
    s.overwrite(node.start, node.end, short ? `${name}: ${boundName(name)}` : boundName(name));
  }
  writeDependencies(s, reads);
  const names = [...new Set(reads.map(({ hook }) => `${hook} as ${LOCAL[hook]}`))];
  const kit = file.replaceAll('\\', '/').includes(KIT_ROOT) ? '#ui/core' : '@kromatv/ui/kit';
  return names.length === 0 ? '' : `import { ${names.join(', ')} } from '${kit}';`;
}
