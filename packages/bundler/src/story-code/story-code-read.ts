// The workbench lists every story before it runs one, and a story names itself in MDX. Read off
// the compiled module; a file that cannot be read is left out.

import { relative, sep } from 'node:path';
import type { Program, Property, SpreadElement, VariableDeclarator } from 'acorn';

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

function declaratorsIn(statement: Program['body'][number]): VariableDeclarator[] {
  const declared = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
  return declared?.type === 'VariableDeclaration' ? declared.declarations : [];
}

function definitionIn({ body }: Program): Property[] {
  const story = body
    .flatMap(declaratorsIn)
    .find(({ id }) => id.type === 'Identifier' && id.name === 'story');
  const init = story?.init;
  const object = init?.type === 'CallExpression' ? init.arguments[0] : init;
  return object?.type === 'ObjectExpression'
    ? object.properties.filter((entry): entry is Property => entry.type === 'Property')
    : [];
}

type Value = Property['value'] | SpreadElement | null | undefined;

const textOf = (value: Value): string | undefined =>
  value?.type === 'Literal' && typeof value.value === 'string' ? value.value : undefined;

function textsOf(value: Value): string[] | undefined {
  const texts = value?.type === 'ArrayExpression' ? value.elements.map(textOf) : [];
  return texts.length > 0 && texts.every((text) => text !== undefined) ? texts : undefined;
}

async function definitionOf(fileName: string): Promise<Property[]> {
  const [{ readFile }, { compileMdx }, { Parser }] = await Promise.all([
    import('node:fs/promises'),
    import('../mdx/mdx.mjs'),
    import('acorn'),
  ]);
  try {
    const compiled = await compileMdx(await readFile(fileName, 'utf8'), fileName);
    return definitionIn(Parser.parse(compiled, { ecmaVersion: 'latest', sourceType: 'module' }));
  } catch {
    return [];
  }
}

async function identityOf(fileName: string): Promise<StoryCode> {
  const definition = await definitionOf(fileName);
  const valueOf = (name: string) =>
    definition.find(
      ({ key, computed }) => !computed && key.type === 'Identifier' && key.name === name,
    )?.value;
  return {
    name: textOf(valueOf('name')),
    group: textOf(valueOf('group')),
    aka: textsOf(valueOf('aka')),
  };
}

/** What every `.story.mdx` declares about itself - the `name` and `group` an
 * index lists it by, and the `aka` it is searched by - keyed by
 * repository-relative path. */
export async function readStoryMdxCode(
  repo: string,
  files: readonly string[],
): Promise<StoryCodes> {
  const read = await Promise.all(
    files.map(async (file): Promise<[string, StoryCode]> => [
      keyOf(repo, file),
      await identityOf(file),
    ]),
  );
  return Object.fromEntries(read.filter(([, { name, group }]) => name ?? group));
}
