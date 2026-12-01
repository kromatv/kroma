import { exec } from '../exec';

const REPO = /^[\w.-]+\/[\w.-]+$/;
const GITHUB_REMOTE = /github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/;

/** `owner/name` out of a GitHub remote, in the https, ssh and scp forms git
 *  accepts; `null` for a remote somewhere else. */
export function repoFromRemote(remote: string): string | null {
  const match = GITHUB_REMOTE.exec(remote.trim());
  return match ? `${match[1]}/${match[2]}` : null;
}

async function quiet(command: string, args: string[], cwd: string): Promise<string | null> {
  try {
    const run = await exec(command, args, { cwd, quiet: true });
    return run.exitCode === 0 ? run.stdout.trim() || null : null;
  } catch {
    return null;
  }
}

/** The repository a module publishes to: `--repo`, else `GITHUB_REPOSITORY`,
 *  else the GitHub remote `origin` points at. */
export async function resolveRepo(given: string | undefined, cwd: string): Promise<string> {
  const named = given ?? process.env.GITHUB_REPOSITORY;
  if (named) {
    if (!REPO.test(named)) {
      throw new Error(`--repo ${named} is not owner/name`);
    }
    return named;
  }
  const remote = await quiet('git', ['remote', 'get-url', 'origin'], cwd);
  const repo = remote ? repoFromRemote(remote) : null;
  if (!repo) {
    throw new Error('no GitHub repository: push this module to one, or pass --repo owner/name');
  }
  return repo;
}

/** A GitHub token: `GH_TOKEN`, else `GITHUB_TOKEN`, else the one the `gh` CLI
 *  is signed in with; `undefined` when there is none. */
export async function resolveToken(cwd: string): Promise<string | undefined> {
  const env = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (env) {
    return env;
  }
  return (await quiet('gh', ['auth', 'token'], cwd)) ?? undefined;
}
