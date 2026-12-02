import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { type Layout, readCatalogs } from '@kromatv/i18n-tools';
import {
  dependenciesOf,
  type Manifest,
  notificationsProblem,
  optionalDependenciesOf,
  satisfies,
} from '@kromatv/registry';
import { writeApiClient } from '../api/api-client';
import { coreGrantProblem } from '../bundle/core-engine';
import { COMPONENT_TARGET, cargo, targetDir } from '../cargo';
import { exec } from '../exec';
import { findProjects, type Project } from '../project';
import { catalogsOf, writeMessageTypes } from './i18n';
import { lockMigrations, migrationProblems } from './migrations';
import { pointProblems } from './points-check';
import { versions } from '../scaffold/plan';
import { floorBeyondRelease } from '../server-floor';
import { writeSlotTypes } from '../slot-types';
import { style } from '../style';
import { uiCheckProblems } from '../ui-check';

export interface CheckOptions {
  dirs: readonly string[];
  rust?: boolean;
  ts?: boolean;
  fix?: boolean;
  cwd?: string;
}

/** The module specifier an `import` or `export ... from` line names, else null. */
export function specifierOf(line: string): string | null {
  const t = line.trim();
  if (!t.startsWith('import') && !t.startsWith('export')) {
    return null;
  }
  const end = Math.max(t.lastIndexOf("'"), t.lastIndexOf('"'));
  if (end < 0) {
    return null;
  }
  const quote = t[end] ?? "'";
  const start = t.lastIndexOf(quote, end - 1);
  if (start < 0) {
    return null;
  }
  const before = t.slice(0, start).trimEnd();
  if (!before.endsWith(' from') && before !== 'import') {
    return null;
  }
  return t.slice(start + 1, end);
}

function sources(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
}

/** Imports a module's frontend must not make: the kit's private alias, and a
 *  relative path that walks out of the module. */
export function importProblems(file: string, code: string, projectDir: string): string[] {
  const out: string[] = [];
  const label = relative(projectDir, file);
  for (const line of code.split('\n')) {
    const spec = specifierOf(line);
    if (spec === null) {
      continue;
    }
    if (spec.startsWith('#ui/')) {
      out.push(`${label}: '${spec}' is the kit's private alias; import from '@kromatv/ui/kit'`);
    } else if (spec.startsWith('.')) {
      const target = join(dirname(file), spec);
      if (relative(projectDir, target).startsWith('..')) {
        out.push(`${label}: '${spec}' reaches outside the module`);
      }
    }
  }
  return out;
}

async function checkTs(project: Project): Promise<string[]> {
  if (!project.ui) {
    return [];
  }
  const tsconfigDir = [project.dir, project.ui.dir].find((d) =>
    existsSync(join(d, 'tsconfig.json')),
  );
  const problems = sources(join(project.ui.dir, 'src')).flatMap((f) =>
    importProblems(f, readFileSync(f, 'utf8'), project.dir),
  );
  if (!tsconfigDir) {
    return [...problems, `${project.manifest.id}: no tsconfig.json beside the frontend`];
  }
  writeMessageTypes([project]);
  writeSlotTypes(project);
  const tsc = await exec('bun', ['x', 'tsc', '--noEmit', '-p', tsconfigDir], { cwd: tsconfigDir });
  if (tsc.exitCode !== 0) {
    problems.push(`${project.manifest.id}: tsc failed`);
  }
  return problems;
}

async function checkRust(project: Project, dir: string): Promise<string[]> {
  const server = project.server;
  if (!server) {
    return [];
  }
  const id = project.manifest.id;
  const problems: string[] = [];
  const lints = ['--', '-D', 'warnings'];
  if ((await cargo(server.dir, ['clippy', '--all-targets', ...lints], dir)) !== 0) {
    problems.push(`${id}: clippy failed`);
  }
  if (!server.bin) {
    return problems;
  }
  const features = server.features.length ? ['--features', server.features.join(',')] : [];
  const component = ['clippy', '--bin', server.bin, ...features, '--target', COMPONENT_TARGET];
  if ((await cargo(server.dir, [...component, ...lints], dir)) !== 0) {
    problems.push(`${id}: clippy failed for ${COMPONENT_TARGET}`);
  }
  return problems;
}

/** A declared range no peer in this tree satisfies. A module's real contract is
 *  the point it consumes, but a range is what the Store resolves an install
 *  against, so one that has rotted past its peer blocks the update rather than
 *  the peer. Peers ship on their own tags, so nothing else notices. */
export function unsatisfiableRanges(projects: readonly Project[]): string[] {
  const version = new Map(projects.map((p) => [p.manifest.id, p.manifest.version]));
  const problems: string[] = [];
  for (const p of projects) {
    const declared = { ...dependenciesOf(p.manifest), ...optionalDependenciesOf(p.manifest) };
    for (const [dep, range] of Object.entries(declared)) {
      const have = version.get(dep);
      if (have === undefined || satisfies(have, range)) {
        continue;
      }
      problems.push(`${p.manifest.id}: needs ${dep}@${range} but this tree has ${have}`);
    }
  }
  return problems;
}

type Catalogs = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

const SOURCE_LOCALE = 'en';

// The catalogs a notification has to be worded in. A module is written in
// English and any other language may lack a message, which then reads in
// English, so English alone is owed where the module has it.
function owed(catalogs: Catalogs): [string, Readonly<Record<string, unknown>>][] {
  const source = catalogs[SOURCE_LOCALE];
  return source ? [[SOURCE_LOCALE, source]] : Object.entries(catalogs);
}

function worded(catalog: Readonly<Record<string, unknown>>, key: string): boolean {
  return key in catalog || `${key}_other` in catalog;
}

/** What a module's declared notification types get wrong: a type outside its
 *  namespace or declared twice, and a key its English catalog has no words
 *  for. `catalogs` maps a locale to its messages, and `layout` is how the
 *  module keeps them, which is how a catalog that lacks one is named. */
export function notificationProblems(
  manifest: Manifest,
  catalogs: Catalogs,
  layout: Layout = 'flat',
): string[] {
  const declared = manifest.notifications ?? [];
  if (declared.length === 0) {
    return [];
  }
  const id = manifest.id;
  const named = notificationsProblem(id, declared);
  const problems = named === null ? [] : [`${id}: ${named}`];
  if (Object.keys(catalogs).length === 0) {
    problems.push(`${id}: declares notifications but ships no locales`);
  }
  const where = (locale: string) =>
    layout === 'flat' ? `locales/${locale}.json` : `locales/${locale}/`;
  for (const type of declared) {
    const keys = new Set([type.titleKey, type.bodyKey, type.labelKey ?? type.titleKey]);
    for (const key of keys) {
      for (const [locale] of owed(catalogs).filter(([, catalog]) => !worded(catalog, key))) {
        problems.push(`${id}: ${type.type} names "${key}", which ${where(locale)} lacks`);
      }
    }
  }
  return problems;
}

async function apiClientProblems(project: Project, dir: string): Promise<string[]> {
  try {
    await writeApiClient(project, dir);
    return [];
  } catch (e) {
    return [e instanceof Error ? e.message : String(e)];
  }
}

async function moduleProblems(
  project: Project,
  dir: string,
  options: CheckOptions,
): Promise<string[]> {
  const rust = options.rust !== false;
  const client = rust ? await apiClientProblems(project, dir) : [];
  const ts = options.ts === false ? [] : await checkTs(project);
  const crate = rust ? await checkRust(project, dir) : [];
  return [...client, ...ts, ...crate];
}

function releaseProblems(projects: readonly Project[], release: string): string[] {
  const problems: string[] = [];
  for (const p of projects) {
    const beyond = floorBeyondRelease(p.manifest, release);
    const grant = coreGrantProblem(p.manifest.storage?.core);
    if (beyond) {
      problems.push(beyond);
    }
    if (grant) {
      problems.push(`${p.manifest.id}: ${grant}`);
    }
  }
  return problems;
}

async function projectProblems(
  project: Project,
  options: CheckOptions,
  dir: string,
): Promise<string[]> {
  console.log(`\n${style.bold(project.manifest.id)}`);
  if (options.fix) {
    for (const name of lockMigrations(project)) {
      console.log(`  locked migrations/${name}`);
    }
  }
  const messages = catalogsOf(project);
  return [
    ...notificationProblems(project.manifest, readCatalogs(messages), messages.layout),
    ...uiCheckProblems(project.manifest),
    ...migrationProblems(project),
    ...pointProblems(project),
    ...(await moduleProblems(project, dir, options)),
  ];
}

/** `kroma check`: every manifest valid and unique, its notification types
 *  worded in every catalog, its `ui` naming slots the core opens, every migration in its lock and unchanged since,
 *  its point contracts valid and in step with the manifest and their definers,
 *  the generated client current, the frontend typed and its imports in bounds,
 *  the crate clean under clippy here and for the component target. `fix` locks
 *  the new migrations first. */
export async function checkCommand(options: CheckOptions): Promise<number> {
  const cwd = options.cwd ?? process.cwd();
  const projects = findProjects(options.dirs, cwd);
  const dir = targetDir(cwd, projects);
  const problems: string[] = [];

  const seen = new Map<string, string>();
  for (const p of projects) {
    const first = seen.get(p.manifest.id);
    if (first) {
      problems.push(`duplicate module id "${p.manifest.id}" in ${first} and ${p.dir}`);
    }
    seen.set(p.manifest.id, p.dir);
  }
  problems.push(
    ...unsatisfiableRanges(projects),
    ...releaseProblems(projects, versions(cwd).server),
  );

  for (const project of projects) {
    problems.push(...(await projectProblems(project, options, dir)));
  }

  if (problems.length > 0) {
    const count = `${problems.length} problem(s)`;
    console.error(`\n${style.red(count)}`);
    for (const p of problems) {
      console.error(`  - ${p}`);
    }
    return 1;
  }
  console.log(`\n${style.green('every check passed')} (${projects.length} module(s))`);
  return 0;
}
