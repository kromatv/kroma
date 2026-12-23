import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { foldHistory, type VersionHistory } from '@kromatv/registry';
import { summary } from '../github/actions';
import { missingReleases } from './modules-history';
import { describeAll, publishedHistory, releases } from './modules-history-source';

function write(out: string, history: VersionHistory): void {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(history, null, 2)}\n`);
}

function counted({ modules }: VersionHistory): string {
  const versions = Object.values(modules).reduce((n, v) => n + Object.keys(v).length, 0);
  return `${versions} version(s) of ${Object.keys(modules).length} module(s)`;
}

/** `bun run ci modules-history`: add every module release the published version
 *  history does not describe yet, reading each one's manifest at its tag. The
 *  first run builds the history; every later run repairs it. */
export async function main(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      repo: { type: 'string' },
      published: { type: 'string' },
      out: { type: 'string', default: 'dist/registry/history.json' },
    },
  });
  const repo = values.repo ?? process.env.GH_REPO ?? process.env.GITHUB_REPOSITORY;
  if (!repo) {
    throw new Error('--repo owner/name is required (or set GH_REPO)');
  }
  const source =
    values.published ?? `https://github.com/${repo}/releases/download/modules/history.json`;

  const published = await publishedHistory(source);
  const missing = missingReleases(await releases(repo), published);
  const described = await describeAll(repo, missing);
  const history = foldHistory(published, described, new Date().toISOString());

  write(values.out, history);
  summary(
    `Version history: ${counted(history)}, ${described.length} of ${missing.length} missing release(s) added this run.`,
  );
}
