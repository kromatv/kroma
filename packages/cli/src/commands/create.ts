import { relative } from 'node:path';
import { workingDir } from '../project';
import { exampleNamed } from '../scaffold/example';
import { installed, startHistory } from '../scaffold/folder';
import { type Place, placeOf } from '../scaffold/place';
import { type Site, type Written, writeExample, writeModule } from '../scaffold/write';
import { type AnswerOptions, answersFor, exampleId } from './create-answers';
import { folderFor, nextSteps } from './create-place';
import { GUIDED, PLAIN, type Voice } from './create-voice';

export interface CreateOptions extends AnswerOptions {
  /** One of the SDK's own examples, copied under the id asked for. */
  example?: string;
  /** Join the KROMA checkout the command runs in, rather than look for one. */
  inRepo?: boolean;
  install?: boolean;
  cwd?: string;
}

interface Start {
  id: string;
  write: (site: Site) => Written;
}

function startOf(options: CreateOptions, place: Place): Promise<Start> {
  const { example } = options;
  return example === undefined ? fromAnswers(options, place) : fromExample(example, options, place);
}

async function fromExample(name: string, options: AnswerOptions, { home }: Place): Promise<Start> {
  if (home === 'kroma') {
    throw new Error('an example is a project of its own: create it outside the KROMA checkout');
  }
  const example = exampleNamed(name);
  const id = await exampleId(options, example.manifest.id);
  return { id, write: (site) => writeExample(example, id, site) };
}

async function fromAnswers(options: AnswerOptions, { home }: Place): Promise<Start> {
  const a = { ...(await answersFor(options)), home };
  return { id: a.id, write: (site) => writeModule(a, site) };
}

async function install({ target, root }: Site, voice: Voice): Promise<boolean> {
  const done = voice.installing(root ? 'bun install (workspace links)' : 'bun install');
  const ok = await installed(root ?? target);
  done(ok ? 'installed' : 'bun install failed');
  return ok;
}

/** `kroma create [dir]`: a module project from a few answers, or from an
 *  example, installed and ready for `kroma dev`. In a repository that holds
 *  several modules it lands under `modules/`, on the SDK they share. */
export async function createCommand(options: CreateOptions): Promise<number> {
  const cwd = workingDir(options);
  const place = placeOf(cwd, options);
  const start = await startOf(options, place);
  const site = { ...place, target: folderFor(options.dir, start.id, place) };
  const { files, hasPackage } = start.write(site);
  await startHistory(site.target);

  const voice = options.yes ? PLAIN : GUIDED;
  voice.created(start.id, relative(cwd, site.target) || '.', files.length);
  const wanted = options.install !== false && (hasPackage || site.home === 'shared');
  if (wanted && !(await install(site, voice))) {
    return 1;
  }
  voice.next(nextSteps(site));
  return 0;
}
