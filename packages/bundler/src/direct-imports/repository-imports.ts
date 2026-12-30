import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { type ModuleShape, shapeOf } from '@kromatv/ui/vite/module-shape';
import { isDoor } from './origin.ts';
import { type NamesIo, sendNames } from './send-names.ts';

const SOURCE = /(?<!\.d)\.tsx?$/;
const PLATFORM = /\.(?:web|native|ios|android|tizen|webos)\.tsx?$/;
const REEXPORT = /^export\s*[*{]/m;
const ENDINGS = ['.ts', '.tsx', '/index.ts', '/index.tsx'];

/** The repository a native bundle is made from. */
export interface Repository {
  readonly root: string;
  /** The specifiers the client answers with files of its own. */
  readonly own: readonly string[];
}

const fileAt = (base: string) =>
  ENDINGS.map((ending) => base + ending).find((file) => existsSync(file)) ?? null;

function installed(specifier: string, from: string): string | null {
  try {
    const file = createRequire(from).resolve(specifier);
    return SOURCE.test(file) ? file : null;
  } catch {
    return null;
  }
}

function platformStems(dir: string): Set<string> {
  const twins = readdirSync(dir).filter((name) => PLATFORM.test(name));
  return new Set(twins.map((name) => join(dir, name.replace(PLATFORM, ''))));
}

function kept<Value>(read: (key: string) => Value) {
  const known = new Map<string, Value>();
  return (key: string): Value => {
    const value = known.get(key) ?? read(key);
    known.set(key, value);
    return value;
  };
}

function placeOf(root: string, specifier: string, from: string): string | null {
  const [, inside, path] = /^#([a-z]+)\/(.+)$/.exec(specifier) ?? [];
  if (inside && path) {
    return fileAt(join(root, 'packages', inside, 'src', path));
  }
  if (specifier.startsWith('.')) {
    return fileAt(resolve(dirname(from), specifier));
  }
  return specifier.startsWith('@kromatv/') ? installed(specifier, from) : null;
}

function spell(file: string, by: string): string {
  const path = relative(dirname(by), file.replace(SOURCE, '')).replaceAll(sep, '/');
  return path.startsWith('.') ? path : `./${path}`;
}

function repositoryIo({ root, own }: Repository): NamesIo {
  const twinsIn = kept(platformStems);
  const hasTwin = (file: string) => twinsIn(dirname(file)).has(file.replace(SOURCE, ''));
  return {
    shape: kept((file): ModuleShape => {
      const shape = shapeOf(readFileSync(file, 'utf8'), file);
      return hasTwin(file) ? { ...shape, runs: true } : shape;
    }),
    resolve: async (specifier, from) =>
      own.includes(specifier) ? null : placeOf(root, specifier, from),
    spell,
  };
}

/**
 * What a native bundle asks of the disk: `rewrite` sends each name a module
 * asks for to the file that declares it, so a component nothing draws stays out
 * of the bundle though a door of the kit exports it. A file with a twin for one
 * platform is never read through, because the bundler alone knows which of the
 * two it takes.
 */
export function repositoryImports(repository: Repository) {
  const io = repositoryIo(repository);
  return {
    async rewrite(code: string, file: string): Promise<string> {
      return SOURCE.test(file)
        ? (await sendNames(io, { code, file, lang: file.endsWith('x') ? 'tsx' : 'ts' })).code
        : code;
    },
  };
}

function sourcesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && SOURCE.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort((a, b) => a.localeCompare(b));
}

/** A digest of every file that only passes names on, and of which files have a
 *  twin: what decides where a name is sent, besides the module that asks. */
export function doorsHash({ root, own }: Repository): string {
  const hash = createHash('sha256').update(JSON.stringify(own));
  const packages = readdirSync(join(root, 'packages')).map((name) =>
    join(root, 'packages', name, 'src'),
  );
  for (const file of packages.filter((dir) => existsSync(dir)).flatMap(sourcesUnder)) {
    const code = readFileSync(file, 'utf8');
    if (PLATFORM.test(file) || (REEXPORT.test(code) && isDoor(shapeOf(code, file)))) {
      hash.update(relative(root, file)).update(code);
    }
  }
  return hash.digest('hex');
}
