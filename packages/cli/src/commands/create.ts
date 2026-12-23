import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { exec } from '../exec';
import {
  type Answers,
  manifestFor,
  packageJsonFor,
  repoRoot,
  skipInRepo,
  templateVars,
  treesFor,
  tsconfigFor,
  versions,
} from '../scaffold/plan';
import { renderTree, type Vars } from '../scaffold/render';
import { type AnswerOptions, answersFor, isBareId } from './create-answers';
import { GUIDED, PLAIN, type Voice } from './create-voice';
import { LOCK, lockMigrations } from './migrations';

export interface CreateOptions extends AnswerOptions {
  install?: boolean;
  cwd?: string;
}

interface Place {
  cwd: string;
  repo: string | null;
  inRepo: boolean;
}

function write(target: string, rel: string, value: unknown): void {
  writeFileSync(join(target, rel), `${JSON.stringify(value, null, 2)}\n`);
}

function targetFor(options: CreateOptions, id: string, { cwd, repo }: Place): string {
  const explicit = options.dir && !isBareId(options.dir) ? resolve(cwd, options.dir) : null;
  return explicit ?? (repo ? join(repo, 'modules', id) : join(cwd, id));
}

function renderTrees(a: Answers, target: string, vars: Vars): string[] {
  const written: string[] = [];
  for (const tree of treesFor(a)) {
    for (const rel of renderTree(tree, target, vars)) {
      if (a.inRepo && skipInRepo(rel)) {
        rmSync(join(target, rel), { force: true });
        continue;
      }
      written.push(rel);
    }
  }
  if (lockMigrations({ dir: target }).length > 0) {
    written.push(`migrations/${LOCK}`);
  }
  return written;
}

function scaffold(
  a: Answers,
  target: string,
  { cwd, repo }: Place,
): { written: string[]; hasPackage: boolean } {
  const v = versions(cwd);
  const written = renderTrees(a, target, templateVars(a, v));
  write(target, 'module.json', manifestFor(a, v));
  written.push('module.json');
  const pkg = packageJsonFor(a, v);
  if (pkg) {
    write(target, 'package.json', pkg);
    const depth = repo ? relative(repo, target).split('/').length : 0;
    write(target, 'tsconfig.json', tsconfigFor(a, depth));
    written.push('package.json', 'tsconfig.json');
  }
  return { written, hasPackage: pkg !== null };
}

async function install(target: string, { repo, inRepo }: Place, voice: Voice): Promise<boolean> {
  const done = voice.installing(inRepo ? 'bun install (workspace links)' : 'bun install');
  const result = await exec('bun', ['install'], { cwd: repo ?? target, quiet: true });
  if (result.exitCode !== 0) {
    done('bun install failed');
    console.error(result.stderr);
    return false;
  }
  done('installed');
  return true;
}

function cdTo(cwd: string, dir: string): string[] {
  const rel = relative(cwd, dir);
  return rel ? [`cd ${rel}`] : [];
}

function nextSteps(target: string, { cwd, repo }: Place): string {
  const steps = repo
    ? [
        ...cdTo(cwd, repo),
        'bun run kroma login http://localhost:4040',
        `bun run kroma dev ${relative(repo, target)}`,
      ]
    : [...cdTo(cwd, target), 'bunx kroma login http://localhost:4040', 'bunx kroma dev'];
  return steps.join('\n');
}

function emptyFolder(target: string): void {
  if (existsSync(target) && readdirSync(target).length > 0) {
    throw new Error(`${target} exists and is not empty`);
  }
  mkdirSync(target, { recursive: true });
}

/** `kroma create [dir]`: a module project from a few answers, installed and
 *  ready for `kroma dev`. Inside this repository it lands under `modules/`
 *  with workspace links instead. */
export async function createCommand(options: CreateOptions): Promise<number> {
  const { cwd = process.cwd() } = options;
  const a = await answersFor(options, cwd);
  const place = { cwd, repo: a.inRepo ? repoRoot(cwd) : null, inRepo: a.inRepo };
  const target = targetFor(options, a.id, place);
  emptyFolder(target);
  const { written, hasPackage } = scaffold(a, target, place);

  const voice = options.yes ? PLAIN : GUIDED;
  voice.created(a.id, relative(cwd, target) || '.', written.length);
  if (options.install !== false && hasPackage && !(await install(target, place, voice))) {
    return 1;
  }
  voice.next(nextSteps(target, place));
  return 0;
}
