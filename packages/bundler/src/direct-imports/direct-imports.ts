import { readFileSync } from 'node:fs';
import { type ModuleShape, shapeOf } from '@kromatv/ui/vite/module-shape';
import { type Plugin, parseSync } from 'vite';
import { originOf, type SourceIo } from './origin.ts';

const SOURCE = /\.tsx?$/;
const INSTALLED = /\/node_modules\//;

const isSource = (file: string) => SOURCE.test(file) && !INSTALLED.test(file);

type Module = ReturnType<typeof parseSync>['module'];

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

function importsIn({ staticImports }: Module): Taking[] {
  return staticImports.map(({ start, end, moduleRequest, entries }) => {
    const asked = entries.map(({ importName, localName }) => ({
      name: importName.kind === 'Default' ? 'default' : importName.name,
      as: localName.value,
    }));
    return { verb: 'import', start, end, from: moduleRequest.value, asked: byName(asked) };
  });
}

// `import { a } from 'x'; export { a };` is told as an export too, at the place
// of the import that already takes the name.
function exportsIn({ staticExports, staticImports }: Module): Taking[] {
  const imports = new Set(staticImports.map(({ start }) => start));
  return staticExports.flatMap(({ start, end, entries }) => {
    const from = imports.has(start) ? undefined : entries[0]?.moduleRequest?.value;
    const asked = entries.map(({ importName, exportName }) => ({
      name: importName.name,
      as: exportName.name,
    }));
    return from ? [{ verb: 'export', start, end, from, asked: byName(asked) }] : [];
  });
}

/** What replaces a statement keeps its lines, so the source map stays true. */
const asTall = (statement: string, instead: string) =>
  instead + '\n'.repeat(statement.split('\n').length - 1);

interface Sent {
  readonly instead: string;
  readonly through: readonly string[];
}

async function send(io: SourceIo, { verb, from, asked }: Taking, by: string): Promise<Sent | null> {
  const file = await io.resolve(from, by);
  if (file === null) {
    return null;
  }
  const origins = await Promise.all(asked.map(({ name }) => originOf(io, { file, name })));
  const through = origins.flatMap((origin) => origin?.through ?? []);
  const lines = asked.map(({ name, as }, at) => {
    const origin = origins[at] ?? { file, name };
    return `${verb} { ${origin.name} as ${as} } from ${JSON.stringify(origin.file)};`;
  });
  return through.length > 0 ? { instead: lines.join(' '), through } : null;
}

/** `code` with every name it asks for sent to the file that declares it, and
 *  the files the names came through. */
async function sendNames(io: SourceIo, code: string, file: string) {
  const { module } = parseSync('module.js', code);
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

/** What each source file exports, read once until `forget` hears of a save. */
function shapesOnDisk() {
  const shapes = new Map<string, ModuleShape>();
  return {
    forget: (file: string): void => {
      shapes.delete(file);
    },
    shape: (file: string): ModuleShape | null => {
      if (!isSource(file)) {
        return null;
      }
      const read = shapes.get(file) ?? shapeOf(readFileSync(file, 'utf8'), file);
      shapes.set(file, read);
      return read;
    },
  };
}

/**
 * On a dev server, sends an import straight to the file that declares each
 * name. A page that takes one button from `@kromatv/ui/kit` otherwise loads
 * every component of the kit, a request each, which a build never does.
 */
export function directImports(): Plugin {
  const { shape, forget } = shapesOnDisk();
  return {
    name: 'kroma:direct-imports',
    apply: 'serve',
    enforce: 'post',
    hotUpdate: ({ file }) => forget(file),
    transform: {
      filter: { id: { include: /\.tsx?(?:$|\?)/, exclude: INSTALLED }, code: /\bfrom\b/ },
      async handler(code, id) {
        const resolve = async (specifier: string, from: string) => {
          const found = await this.resolve(specifier, from);
          return found && isSource(found.id) ? found.id : null;
        };
        const sent = await sendNames({ shape, resolve }, code, id.split('?')[0] ?? id);
        for (const file of sent.through) {
          this.addWatchFile(file);
        }
        return { code: sent.code, map: null };
      },
    },
  };
}
