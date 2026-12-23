import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Project } from '../project';
import { digest, migrationProblems } from './migrations';

const FRESH = {
  throwaway: 'stop kroma dev and start it again',
  kept: 'uninstall the module there, which deletes its data, and save again',
};

/** The migrations the server ran during one `kroma dev`, which it never runs
 *  a second time. */
export class DevMigrations {
  private readonly ran = new Map<string, string>();

  constructor(
    private readonly project: Project,
    private readonly server: { throwaway: boolean },
  ) {}

  /** Throws what `kroma check` would say of `migrations/`: cargo does not look
   *  again at the folder for a file the lock does not name. */
  verify(): void {
    const problems = migrationProblems(this.project);
    if (problems.length > 0) {
      throw new Error(problems.join('\n  '));
    }
  }

  /** Records what an install ran, and answers a line for each file that
   *  changed since the server ran it. */
  installed(): string[] {
    const files = this.digests();
    const stale = [...files].filter(([name, hash]) => (this.ran.get(name) ?? hash) !== hash);
    for (const [name, hash] of files) {
      this.ran.set(name, hash);
    }
    const fresh = this.server.throwaway ? FRESH.throwaway : FRESH.kept;
    return stale.map(
      ([name]) =>
        `the server already ran migrations/${name} as it was, and never runs it twice; for a database made from the new one, ${fresh}`,
    );
  }

  private digests(): Map<string, string> {
    const dir = join(this.project.dir, 'migrations');
    const names = existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith('.sql')) : [];
    return new Map(names.map((name) => [name, digest(readFileSync(join(dir, name)))]));
  }
}
