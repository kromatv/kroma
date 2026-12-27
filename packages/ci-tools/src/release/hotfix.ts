import { matchesAny } from '../glob';
import type { Commit } from './commits';
import { nextVersion } from './next-version';

const LINE = /^release\/(\d+\.\d+)$/;

const MIGRATIONS = [
  'server/crates/kroma-db/src/schema/{baseline.sql,legacy.rs,migrations.rs,steps.rs}',
  'server/crates/kroma-db/src/schema/{steps/**,table_versions.json}',
  'server/crates/kroma-engine/src/services/upgrade_tasks.rs',
];

/** What a release branch holds since the release it was cut at. */
export interface SinceRelease {
  last: string | null;
  commits: readonly Commit[];
  files: readonly string[];
}

/** The `X.Y` whose hotfixes `branch` ships, or null for a branch that ships none. */
export const lineOf = (branch: string | undefined) => LINE.exec(branch ?? '')?.[1] ?? null;

/**
 * The hotfix `release/<line>` is heading for: the patch after its last release,
 * or that release again when nothing in it is releasable. Throws on what a
 * hotfix never carries: a feature, a breaking change, or a migration of the
 * data an installed server holds.
 */
export function hotfixVersion(line: string, { last, commits, files }: SinceRelease): string {
  if (!last?.startsWith(`${line}.`)) {
    throw new Error(`release/${line} holds no v${line}.Z release: cut it at the tag it fixes`);
  }
  const feature = commits.find(({ breaking, type }) => breaking || type === 'feat');
  if (feature) {
    throw new Error(`a hotfix carries fixes alone, not '${feature.type}: ${feature.text}'`);
  }
  const migration = files.find((file) => matchesAny(file, MIGRATIONS));
  if (migration) {
    throw new Error(`a hotfix leaves the stored data as it is, and this one changes ${migration}`);
  }
  return nextVersion(last, commits) ?? last;
}
