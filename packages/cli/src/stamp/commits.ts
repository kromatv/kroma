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
      const [subject = '', body = ''] = record.split(FIELD);
      return { subject, body };
    });
}

/** The commits since `tag` that touched `dir`, newest first, or `null` when
 *  this checkout has no such tag. */
export async function commitsSince(
  tag: string,
  dir: string,
  cwd: string,
): Promise<CommitMessage[] | null> {
  const ref = `refs/tags/${tag}`;
  const known = await exec('git', ['rev-parse', '--quiet', '--verify', ref], { cwd, quiet: true });
  if (known.exitCode !== 0) {
    return null;
  }
  const format = `--format=%s${FIELD}%b${RECORD}`;
  const log = await exec('git', ['log', format, `${ref}..HEAD`, '--', dir], { cwd, quiet: true });
  return log.exitCode === 0 ? parseLog(log.stdout) : null;
}
