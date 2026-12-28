import { setTimeout as delay } from 'node:timers/promises';
import { $ } from 'bun';
import { z } from 'zod';
import { warning } from './actions';
import type { Event, Repo } from './event';
import { withoutQuietLock } from './lock';

const NO_COMMIT = '0'.repeat(40);
const PER_PAGE = 100;
const MAX_PAGES = 30;
const COMPARE_FILE_CAP = 300;
const ATTEMPTS = 4;
const BACKOFF_MS = 2000;

const File = z.object({
  filename: z.string().nonempty(),
  previous_filename: z.string().nonempty().optional(),
  patch: z.string().default(''),
});
const FileList = z.array(File);
type Files = z.infer<typeof FileList>;
const Compare = z.object({ files: FileList.default([]) });

export type Changed = string[] | 'all';

/** Both names of a file that moved: whoever still says the old one is touched too. */
const namesOf = (file: z.infer<typeof File>) =>
  file.previous_filename === undefined ? [file.filename] : [file.filename, file.previous_filename];

const listed = (files: Files) =>
  withoutQuietLock(files.flatMap(namesOf), (lock) =>
    files
      .filter((file) => file.filename === lock)
      .map((file) => file.patch)
      .join('\n'),
  );

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

type Answer = { body: unknown } | { failure: string; final: boolean };

async function ask(url: string, headers: Record<string, string>): Promise<Answer> {
  try {
    const res = await fetch(url, { headers });
    if (res.ok) {
      return { body: await res.json() };
    }
    return { failure: `answered ${res.status}`, final: res.status !== 429 && res.status < 500 };
  } catch (error) {
    return { failure: reasonOf(error), final: false };
  }
}

/** One GET on the repository's REST API, retried on a 429 or a 5xx. */
export async function githubGet(repo: Repo, path: string): Promise<unknown> {
  const headers: Record<string, string> = {
    accept: 'application/vnd.github+json',
    'user-agent': 'kroma-ci-tools',
    'x-github-api-version': '2022-11-28',
  };
  if (repo.token) {
    headers.authorization = `Bearer ${repo.token}`;
  }
  let failure = '';
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    if (attempt > 1) {
      await delay(BACKOFF_MS * 2 ** (attempt - 2));
    }
    const answer = await ask(`https://api.github.com/repos/${repo.slug}${path}`, headers);
    if ('body' in answer) {
      return answer.body;
    }
    failure = answer.failure;
    if (answer.final) {
      break;
    }
  }
  throw new Error(`GitHub ${path} ${failure}`);
}

/** What `list` answers, or `'all'` with a warning when it fails. */
export async function orAll(list: () => Promise<Changed>): Promise<Changed> {
  try {
    return await list();
  } catch (error) {
    warning(`${reasonOf(error)}; the change cannot be listed, so every lane runs`);
    return 'all';
  }
}

async function filesOnEveryPage(repo: Repo, number: number): Promise<Files | 'all'> {
  const files: Files = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const path = `/pulls/${number}/files?per_page=${PER_PAGE}&page=${page}`;
    const batch = FileList.parse(await githubGet(repo, path));
    files.push(...batch);
    if (batch.length < PER_PAGE) {
      return files;
    }
  }
  return 'all';
}

async function pullRequestFiles(repo: Repo, number: number): Promise<Changed> {
  const files = await filesOnEveryPage(repo, number);
  return files === 'all' ? 'all' : await listed(files);
}

async function pushFiles(repo: Repo, before: string, after: string): Promise<Changed> {
  if (before === NO_COMMIT) {
    return 'all';
  }
  const { files } = Compare.parse(await githubGet(repo, `/compare/${before}...${after}`));
  if (files.length >= COMPARE_FILE_CAP) {
    return 'all';
  }
  return await listed(files);
}

const lines = (output: string): string[] => output.split('\n').filter((line) => line !== '');

async function localFiles(base: string): Promise<string[]> {
  const committed = await $`git diff --name-only --no-renames ${base}...HEAD`.text();
  const pending = await $`git status --porcelain --untracked-files=all`.text();
  const changed = [...lines(committed), ...lines(pending).map((line) => line.slice(3).trim())];
  return await withoutQuietLock([...new Set(changed)], (lock) =>
    $`git diff --unified=0 --merge-base ${base} -- ${lock}`.text(),
  );
}

/**
 * The files a change touches, or `'all'` when they cannot be listed: a push
 * with no parent, a diff GitHub truncates, a GitHub that still fails after its
 * retries, anything that is not a push or a pull request. Off Actions it is
 * the working tree against `base`.
 */
export async function changedFiles(event: Event, repo: () => Repo, base: string): Promise<Changed> {
  switch (event.kind) {
    case 'pull_request': {
      const from = repo();
      return await orAll(() => pullRequestFiles(from, event.number));
    }
    case 'push': {
      const from = repo();
      return await orAll(() => pushFiles(from, event.before, event.after));
    }
    case 'local':
      return await localFiles(base);
    default:
      return 'all';
  }
}
