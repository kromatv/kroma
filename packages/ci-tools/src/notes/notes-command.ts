import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { setOutput, summary } from '../github/actions';
import { NOTES } from '../channels/canary-command';
import { commitOf, commitsSince, heading } from '../release/history';
import type { Commit } from '../release/commits';
import { fallbackCanary, fallbackNote, hasReleasable } from './notes-draft';
import { type DraftedRelease, draftCanary, draftRelease } from './notes-model';
import { reviewNote, usable } from './notes-review';
import { isHandWritten } from '../release/release-folder';
import { root } from '../root';

/** The marker the canary body ends with, naming the commit it was written for. */
export const CANARY_MARKER = 'kroma-canary-commit';

interface ReleaseRequest {
  version?: string;
  to: string;
  force: boolean;
  review?: string;
}

function writeNotes(target: string, commits: Commit[], drafted: DraftedRelease | null): string[] {
  const folder = join(root, 'releases', target);
  mkdirSync(folder, { recursive: true });
  const sources = (['en', 'fr'] as const).map((lang) => {
    const written = usable(drafted?.[lang], lang);
    writeFileSync(join(folder, `${lang}.md`), written ?? fallbackNote(commits, lang));
    return `${lang}.md ${written ? 'by the model' : 'from the subjects'}`;
  });
  writeFileSync(join(folder, 'release.json'), `${JSON.stringify({ draft: true }, null, 2)}\n`);
  return sources;
}

async function release({ version, to, force, review }: ReleaseRequest): Promise<void> {
  const { last, commits, version: next } = heading(to, version);
  const target = version ?? (next !== last ? next : null);
  if (!target) {
    throw new Error(`nothing releasable since v${last}`);
  }
  if (isHandWritten(target) && !force) {
    throw new Error(`releases/${target} is hand-written; pass --force to replace it`);
  }
  const drafted = await draftRelease(target, commits);
  const sources = writeNotes(target, commits, drafted);
  if (review) {
    writeFileSync(review, reviewNote(drafted));
  }
  setOutput('version', target);
  summary(`Drafted releases/${target}: ${sources.join(', ')}.`);
}

interface CanaryRequest {
  to: string;
  since?: string;
  out: string;
}

async function canary({ to, since, out }: CanaryRequest): Promise<void> {
  const commits = commitsSince(since ?? `${to}~1`, to);
  const drafted = hasReleasable(commits) ? await draftCanary(commits) : null;
  const notes = (drafted ?? fallbackCanary(commits)).trimEnd();
  const sha = commitOf(to);
  writeFileSync(
    out,
    `${NOTES}\n\n## In the newest build\n\n${notes}\n\n<!-- ${CANARY_MARKER}: ${sha} -->\n`,
  );
  console.log(notes);
}

export async function main(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      version: { type: 'string' },
      to: { type: 'string', default: 'HEAD' },
      canary: { type: 'string' },
      since: { type: 'string' },
      force: { type: 'boolean', default: false },
      review: { type: 'string' },
    },
  });
  if (values.canary) {
    await canary({ to: values.to, since: values.since, out: values.canary });
  } else {
    await release(values);
  }
}
