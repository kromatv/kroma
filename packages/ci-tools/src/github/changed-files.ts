import { setTimeout as delay } from 'node:timers/promises';
import { $ } from 'bun';
import { z } from 'zod';
import { warning } from './actions';
import type { Event, Repo } from './event';

const NO_COMMIT = '0'.repeat(40);
const PER_PAGE = 100;
const MAX_PAGES = 30;
const COMPARE_FILE_CAP = 300;
const ATTEMPTS = 4;
const BACKOFF_MS = 2000;

const FileList = z.array(z.object({ filename: z.string().nonempty() }));
const Compare = z.object({ files: FileList.default([]) });

export type Changed = string[] | 'all';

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

async function paged(
  repo: Repo,
  path: string,
  read: (body: unknown) => string[],
): Promise<Changed> {
  const files: string[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const batch = read(await githubGet(repo, `${path}per_page=${PER_PAGE}&page=${page}`));
    files.push(...batch);
    if (batch.length < PER_PAGE) {
      return files;
    }
  }
  return 'all';
}

function pullRequestFiles(repo: Repo, number: number): Promise<Changed> {
  return paged(repo, `/pulls/${number}/files?`, (body) =>
    FileList.parse(body).map((f) => f.filename),
  );
}

async function pushFiles(repo: Repo, before: string, after: string): Promise<Changed> {
  if (before === NO_COMMIT) {
    return 'all';
  }
  const { files } = Compare.parse(await githubGet(repo, `/compare/${before}...${after}`));
  if (files.length >= COMPARE_FILE_CAP) {
    return 'all';
  }
  return files.map((f) => f.filename);
}

const lines = (output: string): string[] => output.split('\n').filter((line) => line !== '');

async function localFiles(base: string): Promise<string[]> {
  const committed = await $`git diff --name-only ${base}...HEAD`.text();
  const pending = await $`git status --porcelain --untracked-files=all`.text();
  return [...new Set([...lines(committed), ...lines(pending).map((line) => line.slice(3).trim())])];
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
