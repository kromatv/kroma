import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Preset, presetOf } from './entries';

/** The name the released SDK's packages take beside the ones they are compared with. */
export const RELEASED = '@released/';

const OURS = '@kromatv/';
const I18N = `${OURS}i18n`;
const ICONS = join('ui', 'src', 'lib', 'icons', 'glyphs.d.ts');
const NEW_ICONS = '../../../../../../now/types/ui/src/lib/icons/glyphs';

/** What a caller of `T` may write, looked at one level down for a set of parts
 *  such as `Dialog.Root`: `Takes` for the values, `Props` for the names. Neither
 *  looks at what `T` answers. */
const CALLED = `type Any<T> = 0 extends 1 & T ? true : false;
type Call = (...args: never[]) => unknown;
type First<T> = T extends (first: infer P, ...rest: never[]) => unknown ? P : never;
type Names<P> = Any<P> extends true ? any
  : string extends keyof P ? {} : { [K in keyof P]-?: true };
type Values<T> = Any<T> extends true ? any
  : T extends (...args: infer P) => unknown ? (...args: P) => unknown : unknown;
type NamesOf<T> = Any<T> extends true ? any
  : T extends Call ? (First<T> extends object ? Names<First<T>> : {}) : {};
export type Takes<T> = T extends Call ? Values<T>
  : T extends object ? (string extends keyof T ? unknown : { [K in keyof T]: Values<T[K]> }) : unknown;
export type Props<T> = T extends Call ? NamesOf<T>
  : T extends object ? (string extends keyof T ? {} : { [K in keyof T]: NamesOf<T[K]> }) : {};
`;

/** A line of the probe, and what it means when the compiler refuses it. */
export interface Question {
  /** The export asked about, the same for every question on it. */
  id: string;
  entry: string;
  name: string;
  kind: 'gone' | 'Takes' | 'Props';
}

/** Where the two SDKs are unpacked. */
export interface Sdks {
  released: string;
  now: string;
}

export interface Probe {
  dir: string;
  questions: readonly Question[];
}

// The catalogs' keys come and go with the text of a screen, so both sides share one list.
function renamed(text: string): string {
  return text.replaceAll(OURS, RELEASED).replaceAll(`${RELEASED}i18n`, I18N);
}

function withNewIcons(text: string): string {
  return text.replace(
    /^type IconName = (.+);$/m,
    `type IconName = import('${NEW_ICONS}').IconName | ($1);`,
  );
}

// The declarations name each other through the package's own `imports`, so it comes along.
function copyTypes(sdk: string, to: string): void {
  cpSync(join(sdk, 'types'), join(to, 'types'), { recursive: true });
  cpSync(join(sdk, 'package.json'), join(to, 'package.json'));
}

function rename(types: string): void {
  const files = readdirSync(types, { recursive: true, encoding: 'utf8' }).filter(
    (file) => file.endsWith('.d.ts') && !file.startsWith('react-native'),
  );
  for (const file of files) {
    const path = join(types, file);
    const text = renamed(readFileSync(path, 'utf8'));
    writeFileSync(path, file === ICONS ? withNewIcons(text) : text);
  }
}

function pathsOf(preset: Preset, folder: string): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(preset.compilerOptions.paths).map(([name, files]) => [
      name,
      files.map((file) => file.replace('./', `./${folder}/`)),
    ]),
  );
}

function releasedPaths(preset: Preset): Record<string, string[]> {
  const ours = Object.entries(pathsOf(preset, 'released')).filter(([name]) =>
    name.startsWith(OURS),
  );
  return Object.fromEntries(ours.map(([name, files]) => [name.replace(OURS, RELEASED), files]));
}

function lineOf({ entry, name, kind }: Question, at: number): string {
  if (kind === 'gone') {
    return `import type { ${name} as _${at} } from '${entry}';`;
  }
  const of = (from: string): string => `typeof import('${from}')['${name}']`;
  const released = of(entry.replace(OURS, RELEASED));
  return `export const _${at}: ${kind}<${released}> = {} as ${kind}<${of(entry)}>;`;
}

/** Writes in `dir` a TypeScript project that asks one question a line, of a
 *  released SDK against another. */
export function writeProbe(sdks: Sdks, probe: Probe): void {
  const { dir, questions } = probe;
  mkdirSync(dir, { recursive: true });
  copyTypes(sdks.now, join(dir, 'now'));
  copyTypes(sdks.released, join(dir, 'released'));
  rename(join(dir, 'released', 'types'));
  const preset = presetOf(sdks.now);
  preset.compilerOptions.paths = {
    ...pathsOf(preset, 'now'),
    ...releasedPaths(presetOf(sdks.released)),
  };
  writeFileSync(
    join(dir, 'tsconfig.json'),
    JSON.stringify({ ...preset, files: ['questions.ts'] }, null, 2),
  );
  writeFileSync(join(dir, 'called.d.ts'), CALLED);
  const asked = questions.map((question, at) => lineOf(question, at));
  const lines = ["import type { Props, Takes } from './called';", ...asked];
  writeFileSync(join(dir, 'questions.ts'), `${lines.join('\n')}\n`);
}
