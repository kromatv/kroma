import { relative } from 'node:path';
import { exec } from '../exec';
import { workingDir } from '../project';
import { exampleNamed } from '../scaffold/example';
import { repoRoot } from '../scaffold/versions';
import { type Written, writeExample, writeModule } from '../scaffold/write';
import { type AnswerOptions, answersFor, exampleId } from './create-answers';
import { folderFor, nextSteps, type Place } from './create-place';
import { GUIDED, PLAIN, type Voice } from './create-voice';

export interface CreateOptions extends AnswerOptions {
  /** One of the SDK's own examples, copied under the id asked for. */
  example?: string;
  install?: boolean;
  cwd?: string;
}

interface Start {
  id: string;
  inRepo: boolean;
  write: (target: string, repo: string | null) => Written;
}

function startOf(options: CreateOptions, cwd: string): Promise<Start> {
  const { example } = options;
  return example === undefined ? fromAnswers(options, cwd) : fromExample(example, options, cwd);
}

async function fromExample(name: string, options: AnswerOptions, cwd: string): Promise<Start> {
  if (options.inRepo ?? repoRoot(cwd) !== null) {
    throw new Error('an example is a project of its own: create it outside the KROMA checkout');
  }
  const example = exampleNamed(name);
  const id = await exampleId(options, example.manifest.id);
  return { id, inRepo: false, write: (target) => writeExample(example, id, target) };
}

async function fromAnswers(options: AnswerOptions, cwd: string): Promise<Start> {
  const a = await answersFor(options, cwd);
  return { id: a.id, inRepo: a.inRepo, write: (target, repo) => writeModule(a, target, repo) };
}

async function install(target: string, { repo }: Place, voice: Voice): Promise<boolean> {
  const done = voice.installing(repo ? 'bun install (workspace links)' : 'bun install');
  const result = await exec('bun', ['install'], { cwd: repo ?? target, quiet: true });
  if (result.exitCode !== 0) {
    done('bun install failed');
    console.error(result.stderr);
    return false;
  }
  done('installed');
  return true;
}

async function startHistory(target: string): Promise<void> {
  const git = (...args: string[]) =>
    exec('git', args, { cwd: target, quiet: true }).catch(() => null);
  const inside = await git('rev-parse', '--is-inside-work-tree');
  if (inside && inside.exitCode !== 0) {
    await git('init', '--quiet', '--initial-branch=main');
  }
}

/** `kroma create [dir]`: a module project from a few answers, or from an
 *  example, installed and ready for `kroma dev`. Inside this repository it
 *  lands under `modules/` with workspace links instead. */
export async function createCommand(options: CreateOptions): Promise<number> {
  const cwd = workingDir(options);
  const start = await startOf(options, cwd);
  const place = { cwd, repo: start.inRepo ? repoRoot(cwd) : null };
  const target = folderFor(options.dir, start.id, place);
  const { files, hasPackage } = start.write(target, place.repo);
  await startHistory(target);

  const voice = options.yes ? PLAIN : GUIDED;
  voice.created(start.id, relative(cwd, target) || '.', files.length);
  const wanted = options.install !== false && hasPackage;
  if (wanted && !(await install(target, place, voice))) {
    return 1;
  }
  voice.next(nextSteps(target, place));
  return 0;
}
