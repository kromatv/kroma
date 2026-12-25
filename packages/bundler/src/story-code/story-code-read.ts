// The workbench lists every story before it runs one, and a story names itself in MDX. Read off
// the compiled module; a file that cannot be read is left out.

import { relative, sep } from 'node:path';

/** What the build knows about one story file: the `name`, `group` and `aka` a
 *  workbench needs to LIST and search it without running the module that draws
 *  it. Mirrors `StoryCode` in @kromatv/workbench; kept structural rather than
 *  imported so this build-time module has no runtime dependency on the package. */
export interface StoryCode {
  name?: string;
  group?: string;
  aka?: readonly string[];
}

/** Every story file's identity, keyed by repository-relative path - the one
 *  spelling both bundlers' globs can be reduced to. */
export type StoryCodes = Record<string, StoryCode>;

const keyOf = (repo: string, fileName: string): string =>
  relative(repo, fileName).split(sep).join('/');

type Node = { type: string; [key: string]: unknown };

function declarationOf(statement: Node): Node | null {
  const declared = (
    statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement
  ) as Node | null;
  return declared?.type === 'VariableDeclaration' ? declared : null;
}

function definitionIn(declaration: Node): Node | null {
  for (const declared of declaration.declarations as Node[]) {
    const id = declared.id as Node;
    if (id.type !== 'Identifier' || id.name !== 'story') {
      continue;
    }
    const init = declared.init as Node | null;
    const object = (init?.type === 'CallExpression' ? (init.arguments as Node[])[0] : init) as
      | Node
      | undefined;
    return object?.type === 'ObjectExpression' ? object : null;
  }
  return null;
}

function storyObject(program: { body: readonly Node[] }): Node | null {
  for (const statement of program.body) {
    const declaration = declarationOf(statement);
    if (declaration) {
      return definitionIn(declaration);
    }
  }
  return null;
}

function isNode(value: unknown): value is Node {
  return value instanceof Object && typeof Reflect.get(value, 'type') === 'string';
}

function isKey(entry: unknown, name: string): entry is Node {
  if (!isNode(entry) || entry.type !== 'Property' || entry.computed) {
    return false;
  }
  return isNode(entry.key) && entry.key.type === 'Identifier' && entry.key.name === name;
}

function propertyOf(definition: Node, name: string): unknown {
  const entries: readonly unknown[] = Array.isArray(definition.properties)
    ? definition.properties
    : [];
  return entries.find((entry) => isKey(entry, name))?.value;
}

function textOf(value: unknown): string | undefined {
  return isNode(value) && value.type === 'Literal' && typeof value.value === 'string'
    ? value.value
    : undefined;
}

function textsOf(value: unknown): string[] | undefined {
  if (!isNode(value) || value.type !== 'ArrayExpression' || !Array.isArray(value.elements)) {
    return undefined;
  }
  const texts: (string | undefined)[] = value.elements.map(textOf);
  return texts.every((text) => text !== undefined) ? texts : undefined;
}

async function parseModule(fileName: string): Promise<{ body: readonly Node[] } | null> {
  const [{ readFile }, { compileMdx }, { Parser }] = await Promise.all([
    import('node:fs/promises'),
    import('../mdx/mdx.mjs'),
    import('acorn'),
  ]);
  const text = await readFile(fileName, 'utf8').catch(() => null);
  if (text === null) {
    return null;
  }
  try {
    const compiled = await compileMdx(text, fileName);
    return Parser.parse(compiled, {
      ecmaVersion: 'latest',
      sourceType: 'module',
    }) as unknown as { body: readonly Node[] };
  } catch {
    return null;
  }
}

function identityOf(definition: Node): StoryCode | null {
  const name = textOf(propertyOf(definition, 'name'));
  const group = textOf(propertyOf(definition, 'group'));
  const aka = textsOf(propertyOf(definition, 'aka'));
  if (!name && !group) {
    return null;
  }
  return {
    ...(name ? { name } : null),
    ...(group ? { group } : null),
    ...(aka?.length ? { aka } : null),
  };
}

async function mdxIdentity(fileName: string): Promise<StoryCode | null> {
  const program = await parseModule(fileName);
  const definition = program && storyObject(program);
  return definition ? identityOf(definition) : null;
}

/** What every `.story.mdx` declares about itself - the `name` and `group` an
 * index lists it by, and the `aka` it is searched by - keyed by
 * repository-relative path. */
export async function readStoryMdxCode(
  repo: string,
  files: readonly string[],
): Promise<StoryCodes> {
  const out: StoryCodes = {};
  const read = await Promise.all(files.map(mdxIdentity));
  for (const [at, code] of read.entries()) {
    const file = files[at];
    if (code && file) {
      out[keyOf(repo, file)] = code;
    }
  }
  return out;
}
