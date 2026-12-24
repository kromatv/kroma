import { readFileSync } from 'node:fs';
import { type ModuleShape, shapeOf } from '@kromatv/ui/vite/module-shape';
import { type ESTree, type Plugin, parseSync } from 'vite';
import { originOf, type SourceIo } from './origin.ts';

const SOURCE = /\.tsx?$/;
const INSTALLED = /\/node_modules\//;

const isSource = (file: string) => SOURCE.test(file) && !INSTALLED.test(file);

const nameOf = (node: ESTree.ModuleExportName) =>
  node.type === 'Literal' ? node.value : node.name;

type FromAnother = ESTree.ImportDeclaration | (ESTree.ExportNamedDeclaration & { source: object });

const isFromAnother = (statement: ESTree.Program['body'][number]): statement is FromAnother =>
  statement.type === 'ImportDeclaration' ||
  (statement.type === 'ExportNamedDeclaration' && statement.source !== null);

interface Asked {
  readonly name: string;
  readonly as: string;
}

function askedOne(spec: FromAnother['specifiers'][number]): Asked[] {
  switch (spec.type) {
    case 'ExportSpecifier':
      return [{ name: nameOf(spec.local), as: nameOf(spec.exported) }];
    case 'ImportSpecifier':
      return [{ name: nameOf(spec.imported), as: spec.local.name }];
    case 'ImportDefaultSpecifier':
      return [{ name: 'default', as: spec.local.name }];
    default:
      return [];
  }
}

/** The names a statement asks for, or none when it asks for the whole module
 *  or only for what the module does. */
function askedBy({ specifiers }: FromAnother): Asked[] {
  const asked = specifiers.flatMap(askedOne);
  return asked.length === specifiers.length ? asked : [];
}

/** What replaces a statement keeps its lines, so the source map stays true. */
const asTall = (statement: string, instead: string) =>
  instead + '\n'.repeat(statement.split('\n').length - 1);

interface Sent {
  readonly instead: string;
  readonly through: readonly string[];
}

async function send(io: SourceIo, statement: FromAnother, from: string): Promise<Sent | null> {
  const asked = askedBy(statement);
  const file = asked.length > 0 ? await io.resolve(statement.source.value, from) : null;
  if (file === null) {
    return null;
  }
  const verb = statement.type === 'ImportDeclaration' ? 'import' : 'export';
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
async function sendImports(io: SourceIo, code: string, file: string) {
  const imports = parseSync('module.js', code).program.body.filter(isFromAnother);
  const sent = await Promise.all(imports.map((statement) => send(io, statement, file)));
  const direct = imports.reduceRight((text, { start, end }, at) => {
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
    forget: (file: string) => void shapes.delete(file),
    shape(file: string): ModuleShape | null {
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
        const sent = await sendImports({ shape, resolve }, code, id.split('?')[0] ?? id);
        for (const file of sent.through) {
          this.addWatchFile(file);
        }
        return { code: sent.code, map: null };
      },
    },
  };
}
