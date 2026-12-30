import { parseSync } from 'vite';
import { originOf, type SourceIo } from './origin.ts';

type Statements = ReturnType<typeof parseSync>['module'];

/** A name taken from another module, and what it is called here. */
interface Asked {
  readonly name: string;
  readonly as: string;
}

/** A statement that takes names from another module. */
interface Taking {
  readonly verb: 'import' | 'export';
  readonly start: number;
  readonly end: number;
  readonly from: string;
  readonly asked: readonly Asked[];
}

/** The names one statement takes, or none when it takes the whole module, which
 *  has no name to follow. */
function byName(entries: readonly { name: string | null; as: string | null }[]): Asked[] {
  const asked = entries.flatMap(({ name, as }) => (name && as ? [{ name, as }] : []));
  return asked.length === entries.length ? asked : [];
}

const isValue = ({ isType }: { isType: boolean }) => !isType;

function importsIn({ staticImports }: Statements): Taking[] {
  return staticImports.map(({ start, end, moduleRequest, entries }) => {
    const asked = entries.filter(isValue).map(({ importName, localName }) => ({
      name: importName.kind === 'Default' ? 'default' : importName.name,
      as: localName.value,
    }));
    return { verb: 'import', start, end, from: moduleRequest.value, asked: byName(asked) };
  });
}

// `import { a } from 'x'; export { a };` is told as an export too, at the place
// of the import that already takes the name.
function exportsIn({ staticExports, staticImports }: Statements): Taking[] {
  const imports = new Set(staticImports.map(({ start }) => start));
  return staticExports.flatMap(({ start, end, entries }) => {
    const from = imports.has(start) ? undefined : entries[0]?.moduleRequest?.value;
    const asked = entries.filter(isValue).map(({ importName, exportName }) => ({
      name: importName.name,
      as: exportName.name,
    }));
    return from ? [{ verb: 'export', start, end, from, asked: byName(asked) }] : [];
  });
}

/** What replaces a statement keeps its lines, so the source map stays true. */
const asTall = (statement: string, instead: string) =>
  instead + '\n'.repeat(statement.split('\n').length - 1);

/** How a file is reached from another, on top of what each one exports. */
export interface NamesIo extends SourceIo {
  /** The specifier an import written in `by` reaches `file` with. */
  readonly spell: (file: string, by: string) => string;
}

/** A module as it stands when its imports are rewritten. */
export interface Module {
  readonly code: string;
  readonly file: string;
  /** What `code` is written in: a plugin that runs last reads JavaScript. */
  readonly lang: 'js' | 'ts' | 'tsx';
}

interface Sent {
  readonly instead: string;
  readonly through: readonly string[];
}

async function send(io: NamesIo, { verb, from, asked }: Taking, by: string): Promise<Sent | null> {
  const file = await io.resolve(from, by);
  if (file === null) {
    return null;
  }
  const origins = await Promise.all(asked.map(({ name }) => originOf(io, { file, name })));
  const through = origins.flatMap((origin) => origin?.through ?? []);
  const lines = asked.map(({ name, as }, at) => {
    const origin = origins[at];
    const [taken, specifier] = origin?.through.length
      ? [origin.name, io.spell(origin.file, by)]
      : [name, from];
    return `${verb} { ${taken} as ${as} } from ${JSON.stringify(specifier)};`;
  });
  return through.length > 0 ? { instead: lines.join(' '), through } : null;
}

/** The code with every name it asks for sent to the file that declares it, and
 *  the files the names came through. */
export async function sendNames(io: NamesIo, { code, file, lang }: Module) {
  const { module } = parseSync(`module.${lang}`, code);
  const taking = [...importsIn(module), ...exportsIn(module)]
    .filter(({ asked }) => asked.length > 0)
    .sort((a, b) => b.start - a.start);
  const sent = await Promise.all(taking.map((statement) => send(io, statement, file)));
  const direct = taking.reduce((text, { start, end }, at) => {
    const { instead } = sent[at] ?? {};
    return instead
      ? text.slice(0, start) + asTall(text.slice(start, end), instead) + text.slice(end)
      : text;
  }, code);
  return { code: direct, through: new Set(sent.flatMap((one) => one?.through ?? [])) };
}
