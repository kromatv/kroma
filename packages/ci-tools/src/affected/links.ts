import { grouped } from './grouped';
import type { Resolve } from './resolve';
import type { Tree } from './tree';

/** For each file, the files that name it. A catalog of the core is a node per namespace. */
export type Links = ReadonlyMap<string, ReadonlySet<string>>;

/** The nodes a source names. */
export type Names = (file: string, source: string) => string[];

const CODE = /\.(?:[cm]?[jt]sx?|css|mdx)$/;
const TEST = /\.test\.tsx?$/;
const TYPES = /^(?:import|export)\s+type\b[^;]*;/gm;
const STATIC = /^(?:import|export)\b[^'";=(]*'([^']+)'/gm;
const DYNAMIC = /(?<!typeof )\bimport\(\s*'([^']+)'/g;
const CALLED = /\(\s*['"`]((?:#|@kromatv\/)[^'"`\s\\]+)['"`]/g;
const PATH = /['"`](\.{1,2}\/[^'"`\s\\]*)['"`]/g;
const JSX = /@jsxImportSource\s+(@kromatv\/[\w-]+)/g;
const PLACEHOLDER = /\$\{[^}]*\}/g;
const KEY = /['"`]([A-Za-z][A-Za-z0-9]*)\./g;
const CATALOG = /^packages\/core\/src\/locales\/[^/]+\/([^/.]+)(?:\/[^.]+)?\.json$/;

/** Whether what a file names can be read from it. */
export const isCode = (file: string) => CODE.test(file);

/** Whether a file is one the runner runs. */
export const isTestFile = (file: string) => TEST.test(file);

const namespaceNode = (namespace: string) => `catalog:${namespace}`;

/** The node a file is in the graph: itself, or the namespace a core catalog holds. */
export function nodeOf(file: string): string {
  const namespace = CATALOG.exec(file)?.[1];
  return namespace === undefined ? file : namespaceNode(namespace);
}

const found = (source: string, pattern: RegExp) => [
  ...new Set([...source.matchAll(pattern)].flatMap(([, ...groups]) => groups)),
];

const importedBy = (source: string) => {
  const values = source.replaceAll(TYPES, '');
  return [...found(values, STATIC), ...found(values, DYNAMIC)];
};

const namedBy = (source: string) => {
  const values = source.replaceAll(TYPES, '');
  const paths = [...found(values, CALLED), ...found(values, PATH)];
  return new Set([
    ...importedBy(source),
    ...paths.map((path) => path.replaceAll(PLACEHOLDER, '*')),
    ...found(source, JSX).map((name) => `${name}/jsx-dev-runtime`),
  ]);
};

/** What a source imports to run it, which leaves out its types and what it only mentions. */
export const valueImports =
  (resolve: Resolve): Names =>
  (file, source) =>
    importedBy(source).flatMap((specifier) => resolve(file, specifier));

/** Every file a string literal of a source may name: an import, a mock, a glob or a URL is one,
 *  whether or not anything runs it. A message is named by its key, since the core globs all its
 *  catalogs at once: of that glob, only a test's own counts. */
export const literals =
  (resolve: Resolve): Names =>
  (file, source) => {
    const globsCatalogs = (specifier: string, target: string) =>
      specifier.includes('*') && CATALOG.test(target) && !isTestFile(file);
    const files = [...namedBy(source)].flatMap((specifier) =>
      resolve(file, specifier).filter((target) => !globsCatalogs(specifier, target)),
    );
    return [...files.map(nodeOf), ...found(source, KEY).map(namespaceNode)];
  };

/** Who names whom, over every source of the tree. */
export const linksOf = (tree: Tree, names: Names): Links =>
  grouped(
    tree.files
      .filter(isCode)
      .flatMap((file) => names(file, tree.read(file)).map((target) => [target, file] as const)),
  );

/** `start` and every file that names one of them, directly or through others. */
export function reachedFrom(start: Iterable<string>, links: Links): Set<string> {
  const reached = new Set(start);
  for (const file of reached) {
    links.get(file)?.forEach((namer) => reached.add(namer));
  }
  return reached;
}
