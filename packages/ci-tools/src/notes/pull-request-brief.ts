import { z } from 'zod';
import type { Commit } from '../release/commits';
import type { PullRequestBrief } from './notes-prompt';

const MAX_BODY = 4000;
const MAX_FILES = 40;

const PullRequest = z.object({
  title: z.string(),
  body: z.string().nullable(),
  files: z.array(z.object({ path: z.string() })).default([]),
});

/** The squash title `c` was parsed from. */
export function subject(c: Commit): string {
  const head = [c.type, c.scope && `(${c.scope})`, c.breaking && '!'].filter(Boolean);
  return `${head.join('')}: ${c.text}`;
}

function pullRequest(json: string) {
  const { title, body, files } = PullRequest.parse(JSON.parse(json));
  return {
    title,
    body: (body ?? '').slice(0, MAX_BODY),
    files: files.slice(0, MAX_FILES).map((file) => file.path),
  };
}

/** What the writer gets on one commit: its subject, and its pull request when `view` can read it. */
export function brief(c: Commit, view: (pr: number) => string): PullRequestBrief {
  if (!c.pr) {
    return { subject: subject(c), pr: null };
  }
  try {
    return { subject: subject(c), pr: c.pr, ...pullRequest(view(c.pr)) };
  } catch {
    console.warn(`::warning::PR #${c.pr} could not be read; the writer gets its subject alone`);
    return { subject: subject(c), pr: c.pr };
  }
}
