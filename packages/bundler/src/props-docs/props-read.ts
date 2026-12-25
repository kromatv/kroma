// Read by TypeScript 7's checker, as a pattern over the source cannot follow `extends`. By its
// async API: the sync one needs a Node internal Bun does not have. A type is shown as written: the
// checker would turn `IconName` into a union of 6215 names.

import type { Statement } from 'typescript/ast';
import { API, SignatureKind } from 'typescript/async';
import { claimedByParts, type Namespace, namespaceOf, type Part } from './namespace.ts';

/** One documented prop, as the workbench's panel shows it. Mirrors
 * `PropDoc` in @kromatv/workbench; kept structural rather than imported so this
 * build-time module has no runtime dependency on the package. */
export interface PropDoc {
  name: string;
  type: string;
  optional: boolean;
  docs?: string;
}

/** A component's props, keyed `Button` for a plain component and `Dialog.Root`
 * for one part of a compound one. The workbench looks a story's props up by the
 * story's own name, which is the component's name by convention, and reads a
 * compound one's parts off the keys under it - in this map's key order, which is
 * the order its namespace object declares them. */
export type PropDocs = Record<string, PropDoc[]>;

type Entry = [name: string, props: PropDoc[]];

const NOISE = new Set(['key']);

/**
 * Whether a prop DECLARED in this file is the component's own API.
 *
 * A kit component reaches react-native's whole surface by extending it -
 * `ViewProps`, `PressableProps`, `TextProps` - and those props belong to the
 * platform, not to the component: a panel that opens on `onPointerEnterCapture`
 * documents nothing. So a prop counts only when the declaration the checker
 * found for it is one of ours. Re-declaring an inherited prop (<TextField>'s
 * `autoComplete`) writes that declaration in a file of ours, which is exactly
 * why a re-declared prop comes back.
 */
export function ownDeclaration(path: string): boolean {
  return !path.includes('/node_modules/');
}

// `@tag` lines are dropped.
function docsFrom(memberText: string): string {
  const block = /^\s*\/\*\*((?:(?!\*\/)[\s\S])*)\*\//.exec(memberText);
  if (!block?.[1]) {
    return '';
  }
  return block[1]
    .split('\n')
    .map((line) => line.replace(/^\s*\*?/, '').trim())
    .filter((line) => line && !line.startsWith('@'))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type Snapshot = Awaited<ReturnType<API['createSnapshot']>>;
type Project = NonNullable<ReturnType<Snapshot['getProject']>>;
type Checker = Project['checker'];
type PropSymbol = Awaited<ReturnType<Checker['getPropertiesOfType']>>[number];
type Type = Parameters<Checker['getPropertiesOfType']>[0];

type FileOf = (path: string) => ReturnType<Project['program']['getSourceFile']>;

interface Member {
  text: string;
  type: string;
}

// `pos` starts where the previous token ends, so the span has the member's JSDoc. A prop declared
// twice is read from ours.
async function memberOf(symbol: PropSymbol, fileOf: FileOf): Promise<Member | null> {
  const handle = symbol.declarations?.find((declaration) => ownDeclaration(declaration.path));
  const node = (await handle?.resolve()) as
    | { pos: number; end: number; type?: { pos: number; end: number } }
    | undefined;
  const file = handle && (await fileOf(handle.path));
  if (!node || !file) {
    return null;
  }
  const { type } = node;
  return {
    text: file.text.slice(node.pos, node.end),
    type: type ? file.text.slice(type.pos, type.end).trim() : 'unknown',
  };
}

// Null when it is noise or has no declaration.
async function propDocOf(symbol: PropSymbol, fileOf: FileOf): Promise<PropDoc | null> {
  const member = NOISE.has(symbol.name) ? null : await memberOf(symbol, fileOf);
  if (!member) {
    return null;
  }
  const docs = docsFrom(member.text);
  return {
    name: symbol.name,
    type: member.type,
    // Read off the text: TypeScript 7's nodes do not show `questionToken`.
    optional: new RegExp(String.raw`\b${symbol.name}\s*\?\s*:`).test(member.text),
    ...(docs ? { docs } : null),
  };
}

async function propsOfType(type: Type, checker: Checker, fileOf: FileOf): Promise<PropDoc[]> {
  // All at once: the checker answers over a channel, and one trip per prop was slow.
  const symbols = await checker.getPropertiesOfType(type);
  const docs = await Promise.all(symbols.map((symbol) => propDocOf(symbol, fileOf)));
  return docs.filter((doc): doc is PropDoc => doc !== null);
}

function componentOf(statement: Statement): string | undefined {
  const declared = (statement as { name?: { text?: string } }).name?.text;
  return declared?.endsWith('Props') ? declared.slice(0, -'Props'.length) : undefined;
}

// Empty for a statement that is no `*Props`, for one that documents nothing, and for one a
// namespace claims.
async function componentEntries(
  statement: Statement,
  checker: Checker,
  fileOf: FileOf,
  claimed: ReadonlySet<string>,
): Promise<Entry[]> {
  const component = componentOf(statement);
  if (!component || claimed.has(component)) {
    return [];
  }
  const type = await checker.getTypeAtLocation((statement as { name?: unknown }).name as never);
  const props = type && (await propsOfType(type, checker, fileOf));
  return props?.length ? [[component, props]] : [];
}

// The type its component takes, whatever it is called: `ListRow.Group` is a <ListGroup>.
async function partProps(
  part: Part,
  checker: Checker,
  fileOf: FileOf,
): Promise<PropDoc[] | undefined> {
  const type = await checker.getTypeAtLocation(part.value);
  const signatures = type && (await checker.getSignaturesOfType(type, SignatureKind.Call));
  const signature = signatures?.[0];
  if (!signature) {
    return undefined;
  }
  const parameter = await checker.getParameterType(signature, 0);
  return parameter && (await propsOfType(parameter, checker, fileOf));
}

async function namespaceEntries(
  namespace: Namespace,
  checker: Checker,
  fileOf: FileOf,
): Promise<Entry[]> {
  const props = await Promise.all(namespace.parts.map((part) => partProps(part, checker, fileOf)));
  return namespace.parts.flatMap((part, at) => {
    const documented = props[at];
    return documented?.length ? [[`${namespace.name}.${part.name}`, documented] as Entry] : [];
  });
}

/**
 * Read the props of every `interface <Name>Props` in the given project, and of
 * every part of a compound component's namespace object.
 *
 * `tsconfig` is the project whose program the components live in;
 * `include` decides which of its files are scanned (the design system's
 * components, not its tests or its stories).
 */
export async function readPropDocs(
  tsconfig: string,
  include: (fileName: string) => boolean,
): Promise<PropDocs> {
  const api = new API({ cwd: process.cwd() });
  try {
    const snapshot = await api.createSnapshot({ openProjects: [tsconfig] });
    const project = snapshot.getConfiguredProject(tsconfig) ?? snapshot.getProjects()[0];
    if (!project) {
      throw new Error(`props-docs: could not open ${tsconfig}`);
    }
    const { program, checker } = project;

    // Keyed by the file of the declaration, as an inherited prop lives elsewhere. Holds promises,
    // so two lookups share one read.
    const sources = new Map<string, ReturnType<FileOf>>();
    const fileOf: FileOf = (path) => {
      let hit = sources.get(path);
      if (!hit) {
        hit = program.getSourceFile(path);
        sources.set(path, hit);
      }
      return hit;
    };

    // All at once: the checker answers over a channel, so the trips are the cost.
    const names = (await program.getSourceFileNames()).filter(include);
    const files = await Promise.all(names.map((name) => program.getSourceFile(name)));
    const statements = files
      .filter((file) => file !== undefined)
      .flatMap((file) => file.statements);
    // Namespaces first: they decide which flat entries repeat a part.
    const namespaces = statements
      .map(namespaceOf)
      .filter((namespace): namespace is Namespace => namespace !== null);
    const claimed = claimedByParts(namespaces);
    const found = await Promise.all([
      ...namespaces.map((namespace) => namespaceEntries(namespace, checker, fileOf)),
      ...statements.map((statement) => componentEntries(statement, checker, fileOf, claimed)),
    ]);

    const out: PropDocs = {};
    for (const [name, props] of found.flat()) {
      out[name] = props;
    }
    return out;
  } finally {
    await api.close();
  }
}
