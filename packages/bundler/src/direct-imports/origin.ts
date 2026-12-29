import type { ModuleShape, Reexport } from '@kromatv/ui/vite/module-shape';

/** A name one file exports. */
export interface Exported {
  readonly file: string;
  readonly name: string;
}

/** The file that declares a name, what it is called there, and the files that
 *  passed it on. */
export interface Origin extends Exported {
  readonly through: readonly string[];
}

/** How the search reaches the disk: what a source file exports, and the file a
 *  specifier written in `from` stands for. Both answer null for a file that is
 *  not this repository's own source. */
export interface SourceIo {
  readonly shape: (file: string) => ModuleShape | null;
  readonly resolve: (specifier: string, from: string) => Promise<string | null>;
}

/** Whether a file does nothing but pass on what others declare. */
export const isDoor = ({ runs, declared }: ModuleShape) => !runs && declared.size === 0;

function passedOn(shape: ModuleShape, name: string) {
  const given = shape.exports.get(name);
  return given && 'local' in given ? shape.imports.get(given.local) : given;
}

async function firstOf<Item, Found>(
  [item, ...rest]: readonly Item[],
  find: (item: Item) => Promise<Found | null>,
): Promise<Found | null> {
  return item === undefined ? null : ((await find(item)) ?? firstOf(rest, find));
}

async function follow(
  io: SourceIo,
  file: string,
  { source, imported }: Reexport,
): Promise<Origin | null> {
  const target = await io.resolve(source, file);
  const found = target === null ? null : await originOf(io, { file: target, name: imported });
  return found && { ...found, through: [file, ...found.through] };
}

/**
 * The file that declares what `file` exports as `name`, found through every
 * file on the way that does nothing but pass names on. The search ends at the
 * first file that does something else, because skipping it would skip that too.
 * Null when no file on the way exports the name.
 */
export async function originOf(io: SourceIo, { file, name }: Exported): Promise<Origin | null> {
  const shape = io.shape(file);
  if (!shape) {
    return null;
  }
  const here: Origin = { file, name, through: [] };
  if (shape.exports.has(name)) {
    const passed = isDoor(shape) ? passedOn(shape, name) : undefined;
    return passed ? ((await follow(io, file, passed)) ?? here) : here;
  }
  const found = await firstOf(shape.exportAll, (source) =>
    follow(io, file, { source, imported: name }),
  );
  return found && !isDoor(shape) ? here : found;
}
