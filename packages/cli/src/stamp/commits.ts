import { exec } from '../exec';
import type { CommitMessage } from './next-version';

const FIELD = '\x1f';
const RECORD = '\x1e';

function parseLog(out: string): CommitMessage[] {
  return out
    .split(RECORD)
    .map((record) => record.trim())
    .filter(Boolean)
    .map((record) => {
      const end = record.indexOf(FIELD);
      return { subject: record.slice(0, end), body: record.slice(end + 1) };
    });
}

/** The commits since `tag` that touched `dir`, newest first, or `null` when
 *  this checkout has no such tag. */
export async function commitsSince(
  tag: string,
  dir: string,
  cwd: string,
): Promise<CommitMessage[] | null> {
  const format = `--format=%s${FIELD}%b${RECORD}`;
  const since = `refs/tags/${tag}..HEAD`;
  const log = await exec('git', ['log', format, since, '--', dir], { cwd, quiet: true });
  return log.exitCode === 0 ? parseLog(log.stdout) : null;
}
