import type { Usage } from './scan.ts';

interface Chunk {
  readonly type: string;
  readonly isEntry?: boolean;
  readonly imports?: readonly string[];
  readonly moduleIds?: readonly string[];
}

/** One chunk's reading of one catalog file. */
export interface FileUsage {
  readonly named: number;
  readonly of: number;
  readonly whole: boolean;
  readonly keys: string[];
  /** The modules of the chunk that name the file, and how many keys each. */
  readonly from: Record<string, number>;
}

export type ChunkUsage = Record<string, { entry: boolean; files: Record<string, FileUsage> }>;

/** What a build fetches before its first screen: the catalog files its entry
 *  chunks and everything they import statically announce. */
export interface BootUsage {
  readonly chunks: string[];
  /** Messages fetched, over every file. */
  readonly messages: number;
  /** Messages of those the boot code names itself. */
  readonly named: number;
  readonly files: Record<string, BootFile>;
}

export interface BootFile {
  readonly named: number;
  readonly of: number;
  readonly whole: boolean;
  /** The static imports from an entry down to the module naming most of the
   *  file, dependencies left out: why the file is fetched this early. */
  readonly via: string[];
}

/** The static import graph of a build, as the bundler knows it. */
export interface ImportGraph {
  importers(id: string): readonly string[];
  isEntry(id: string): boolean;
  /** How a module is written in the report, where its id is an absolute path. */
  label?(id: string): string;
}

const DEPENDENCY = /[\\/]node_modules[\\/]/;

/** The shortest chain of static imports from an entry down to `id`, with the
 *  dependencies and the bundler's own modules left out. */
export function importChain(id: string, graph: ImportGraph): string[] {
  const below = new Map<string, string | null>([[id, null]]);
  const queue = [id];
  for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
    if (graph.isEntry(at)) {
      const chain: string[] = [];
      for (let step: string | null | undefined = at; step; step = below.get(step)) {
        chain.push(step);
      }
      return chain.filter((step) => !DEPENDENCY.test(step) && !step.startsWith('\0'));
    }
    for (const importer of graph.importers(at)) {
      if (below.has(importer)) {
        continue;
      }
      below.set(importer, at);
      queue.push(importer);
    }
  }
  return [];
}

export interface BuildUsage {
  readonly boot: BootUsage;
  readonly chunks: ChunkUsage;
}

const alphabetical = (a: string, b: string) => (a < b ? -1 : 1);

interface Reading {
  keys: Iterable<string>;
  whole: boolean;
  from: Record<string, number>;
}

/** What several modules, or several chunks, name of each file, added up. */
class Readings extends Map<string, Reading & { keys: Set<string> }> {
  note(file: string, { keys, whole, from }: Reading): void {
    const held = this.get(file) ?? { keys: new Set(), whole: false, from: {} };
    this.set(file, held);
    for (const key of keys) {
      held.keys.add(key);
    }
    held.whole ||= whole;
    Object.assign(held.from, from);
  }
}

type SizeOf = (file: string) => number;

function chunkUsage(
  chunk: Chunk,
  byModule: ReadonlyMap<string, Usage>,
  sizeOf: SizeOf,
): Record<string, FileUsage> {
  const readings = new Readings();
  for (const id of chunk.moduleIds ?? []) {
    for (const [file, { keys, whole }] of byModule.get(id) ?? []) {
      readings.note(file, { keys, whole, from: { [id]: keys.size } });
    }
  }
  const files = [...readings].sort(([a], [b]) => alphabetical(a, b));
  return Object.fromEntries(
    files.map(([file, { keys, whole, from }]) => [
      file,
      { named: keys.size, of: sizeOf(file), whole, keys: [...keys].sort(alphabetical), from },
    ]),
  );
}

function bootChunks(bundle: Readonly<Record<string, Chunk>>): string[] {
  const seen = new Set<string>();
  const queue = Object.keys(bundle).filter((name) => bundle[name]?.isEntry === true);
  for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
    if (seen.has(name)) {
      continue;
    }
    seen.add(name);
    queue.push(...(bundle[name]?.imports ?? []));
  }
  return [...seen].sort(alphabetical);
}

function routeTo(from: Record<string, number>, graph: ImportGraph | undefined): string[] {
  const [reader] = Object.entries(from).sort(([, a], [, b]) => b - a);
  return graph && reader ? importChain(reader[0], graph) : [];
}

function bootReadings(chunks: ChunkUsage, loaded: readonly string[]): Readings {
  const readings = new Readings();
  for (const name of loaded) {
    for (const [file, own] of Object.entries(chunks[name]?.files ?? {})) {
      readings.note(file, own);
    }
  }
  return readings;
}

function bootFiles(
  readings: Readings,
  sizeOf: SizeOf,
  graph: ImportGraph | undefined,
): Record<string, BootFile> {
  return Object.fromEntries(
    [...readings].map(([file, { keys, whole, from }]) => [
      file,
      { named: keys.size, of: sizeOf(file), whole, via: routeTo(from, graph) },
    ]),
  );
}

function summed(files: readonly BootFile[], count: 'of' | 'named'): number {
  return files.reduce((sum, file) => sum + file[count], 0);
}

function labelled({ boot, chunks }: BuildUsage, label: (id: string) => string): BuildUsage {
  const renamed = <T>(record: Record<string, T>, each: (value: T) => T) =>
    Object.fromEntries(Object.entries(record).map(([key, value]) => [key, each(value)]));
  return {
    boot: {
      ...boot,
      files: renamed(boot.files, (file) => ({ ...file, via: file.via.map(label) })),
    },
    chunks: renamed(chunks, (chunk) => ({
      ...chunk,
      files: renamed(chunk.files, (file) => ({
        ...file,
        from: Object.fromEntries(Object.entries(file.from).map(([id, n]) => [label(id), n])),
      })),
    })),
  };
}

/** What each chunk of a build names of each catalog file, from what each of
 *  its modules names, and what that adds up to before the first screen. */
export function usageByChunk(
  bundle: Readonly<Record<string, Chunk>>,
  byModule: ReadonlyMap<string, Usage>,
  keys: ReadonlyMap<string, readonly string[]>,
  graph?: ImportGraph,
): BuildUsage {
  const sizeOf = (file: string) => keys.get(file)?.length ?? 0;
  const chunks: ChunkUsage = {};
  for (const [name, chunk] of Object.entries(bundle)) {
    if (chunk.type !== 'chunk') {
      continue;
    }
    const files = chunkUsage(chunk, byModule, sizeOf);
    if (Object.keys(files).length > 0) {
      chunks[name] = { entry: chunk.isEntry === true, files };
    }
  }
  const loaded = bootChunks(bundle).filter((name) => name in chunks);
  const files = bootFiles(bootReadings(chunks, loaded), sizeOf, graph);
  const read = Object.values(files);
  const boot = {
    chunks: loaded,
    messages: summed(read, 'of'),
    named: summed(read, 'named'),
    files,
  };
  const built = { boot, chunks };
  return graph?.label ? labelled(built, graph.label) : built;
}

/** What to say of a build that fetches more than `limit` messages before its
 *  first screen, the heaviest file first with the imports that led to it, or
 *  null when it holds. */
export function overBoot({ messages, files }: BootUsage, limit: number): string | null {
  if (messages <= limit) {
    return null;
  }
  const lines = Object.entries(files)
    .sort(([, a], [, b]) => b.of - a.of)
    .map(([file, { named, of, via }]) => {
      const through = via.length > 0 ? `, through ${via.slice(-3).join(' > ')}` : '';
      return `  ${file}: ${named} of ${of} named${through}`;
    });
  return [
    `Messages fetched before the first screen: ${messages}. This build allows ${limit}.`,
    ...lines,
  ].join('\n');
}

/** The report file: one build per environment, by its name. */
export function renderUsage(builds: Readonly<Record<string, BuildUsage>>): string {
  return `${JSON.stringify(builds, null, 2)}\n`;
}
