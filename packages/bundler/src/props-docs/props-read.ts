// Prop documentation, read from the components at BUILD time.
//
// The workbench's Props tab shows every prop a component takes, its type and
// the JSDoc line explaining what it is for, read here against a real type
// checker rather than a regex over source text - which cannot follow
// `extends`, so a <Button> would document ten props and take eighteen.
//
// The checker is TypeScript 7's own, which is the version this repo already
// builds with - no second toolchain, and no react-docgen-typescript, whose
// classic-API requirement would have meant pinning TypeScript 5 beside it.
//
// The ASYNC half of that API, deliberately: the sync one reaches for
// `stdout._handle.fd` to run its RPC channel over a raw file descriptor, which
// is a Node internal Bun does not implement - and every build in this repo is
// run by Bun. A Vite plugin's `load` may return a promise, so nothing is lost.
//
// The one subtlety worth keeping: a prop's type is read from the AST as WRITTEN,
// not from `checker.typeToString`. The checker resolves an alias to its
// definition, which turns the honest `icon?: IconName` into a 6215-member union
// of every Tabler glyph, truncated by the compiler and useless to a reader. The
// declaration's own source text is what the author wrote and what a reader wants
// to see; the checker is used only to enumerate WHICH props exist, which is the
// part it is uniquely good at.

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

// Props every React component has and nobody needs told about.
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

// The JSDoc block immediately above a member, as one paragraph. `@tag` lines are dropped: they
// document the author's intent, not the prop.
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

// A declaring file, memoised by the caller. An inherited prop is declared in the file its own
// interface lives in, so this is keyed by the DECLARATION's path rather than the component's.
type FileOf = (path: string) => ReturnType<Project['program']['getSourceFile']>;

interface Member {
  text: string;
  type: string;
}

// A re-declared prop carries both declarations; ours is the one to read. `pos`
// starts at the end of the previous token, so the span carries the member's
// leading trivia, which is where its JSDoc is.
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

// One property, as the panel shows it - or null when it is noise, or has no declaration to read
// a written type and a doc comment out of.
async function propDocOf(symbol: PropSymbol, fileOf: FileOf): Promise<PropDoc | null> {
  const member = NOISE.has(symbol.name) ? null : await memberOf(symbol, fileOf);
  if (!member) {
    return null;
  }
  const docs = docsFrom(member.text);
  return {
    name: symbol.name,
    type: member.type,
    // Read off the declaration text: TS 7's node proxies do not surface
    // `questionToken`, and `name?:` is unambiguous in a member.
    optional: new RegExp(String.raw`\b${symbol.name}\s*\?\s*:`).test(member.text),
    ...(docs ? { docs } : null),
  };
}

async function propsOfType(type: Type, checker: Checker, fileOf: FileOf): Promise<PropDoc[]> {
  // Every prop in flight at once: the checker is an RPC channel, and awaiting
  // one round-trip per prop is what made this plugin show up in build timings.
  const symbols = await checker.getPropertiesOfType(type);
  const docs = await Promise.all(symbols.map((symbol) => propDocOf(symbol, fileOf)));
  return docs.filter((doc): doc is PropDoc => doc !== null);
}

function componentOf(statement: Statement): string | undefined {
  const declared = (statement as { name?: { text?: string } }).name?.text;
  return declared?.endsWith('Props') ? declared.slice(0, -'Props'.length) : undefined;
}

// `interface FooProps { ... }` -> `Foo` and its documented props. Empty for any other statement,
// for a `*Props` that turns out to document nothing, and for one a namespace already claims.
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

// The parameter the part's component takes, whatever the interface behind it is
// called: `ListRow.Group` is a <ListGroup>, which no rule over names could find.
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

    // Each declaring file, fetched once. An inherited prop is declared in the
    // file its interface lives in, not in the component's, so this is keyed by
    // the DECLARATION's path rather than by the component's. The map holds
    // PROMISES so concurrent lookups of one path share a single fetch.
    const sources = new Map<string, ReturnType<FileOf>>();
    const fileOf: FileOf = (path) => {
      let hit = sources.get(path);
      if (!hit) {
        hit = program.getSourceFile(path);
        sources.set(path, hit);
      }
      return hit;
    };

    // Everything in flight at once: the checker is an RPC channel, so the cost
    // model is round-trips, not work.
    const names = (await program.getSourceFileNames()).filter(include);
    const files = await Promise.all(names.map((name) => program.getSourceFile(name)));
    const statements = files
      .filter((file) => file !== undefined)
      .flatMap((file) => file.statements);
    // The namespaces first, because what they claim decides which flat entries
    // are duplicates of a part.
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
