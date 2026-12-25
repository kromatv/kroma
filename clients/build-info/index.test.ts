import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { browsableRemote, collectBuildInfo, productMessage, productVersion } from './index';

const work = mkdtempSync(join(tmpdir(), 'kroma-build-info-'));
afterAll(() => rmSync(work, { recursive: true, force: true }));

let made = 0;

function project(options: { git?: boolean; remote?: string; version?: string } = {}): string {
  made += 1;
  const dir = join(work, `proj-${made}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: options.version ?? '1.2.3' }));
  if (options.git) {
    const run = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
    run('init', '-q');
    run('config', 'user.email', 'test@kroma.test');
    run('config', 'user.name', 'Test');
    run('config', 'commit.gpgsign', 'false');
    if (options.remote) {
      run('remote', 'add', 'origin', options.remote);
    }
    writeFileSync(join(dir, 'a.txt'), 'hello');
    run('add', '.');
    run('commit', '-q', '-m', 'first');
  }
  return dir;
}

describe('browsableRemote', () => {
  it('converts the scp-style remote `git clone git@…` writes', () => {
    expect(browsableRemote('git@github.com:owner/repo.git')).toBe('https://github.com/owner/repo');
  });

  it('converts an ssh:// remote', () => {
    expect(browsableRemote('ssh://git@github.com/owner/repo')).toBe(
      'https://github.com/owner/repo',
    );
  });

  it('converts a git:// remote', () => {
    expect(browsableRemote('git://github.com/owner/repo.git')).toBe(
      'https://github.com/owner/repo',
    );
  });

  it('leaves an https remote browsable', () => {
    expect(browsableRemote('https://github.com/owner/repo.git')).toBe(
      'https://github.com/owner/repo',
    );
  });

  it('DROPS an embedded credential', () => {
    // A CI checkout's origin looks exactly like this, and the result is shown on
    // a settings screen and handed to the system browser.
    expect(browsableRemote('https://x-access-token:ghs_SECRET@github.com/owner/repo')).toBe(
      'https://github.com/owner/repo',
    );
    expect(browsableRemote('https://user:password@gitlab.com/owner/repo.git')).toBe(
      'https://gitlab.com/owner/repo',
    );
  });

  it('drops a credential from the ssh spelling too', () => {
    expect(browsableRemote('ssh://git@git.example.test:2222/owner/repo')).toBe(
      'https://git.example.test:2222/owner/repo',
    );
  });

  it('never returns a string still holding an @', () => {
    for (const remote of [
      'git@github.com:owner/repo.git',
      'ssh://git@github.com/owner/repo',
      'https://x-access-token:ghs_SECRET@github.com/owner/repo',
      'https://user:pw@example.test/o/r',
    ]) {
      expect(browsableRemote(remote)).not.toContain('@');
    }
  });

  it('handles a self-hosted host and a nested path', () => {
    expect(browsableRemote('git@git.example.test:group/sub/repo.git')).toBe(
      'https://git.example.test/group/sub/repo',
    );
  });

  it('trims surrounding whitespace, as git output carries', () => {
    expect(browsableRemote('  git@github.com:owner/repo.git  ')).toBe(
      'https://github.com/owner/repo',
    );
  });

  it('answers null for nothing, and for something unbrowsable', () => {
    for (const remote of [null, undefined, '', '   ', '/srv/git/repo.git', 'not a remote']) {
      expect(browsableRemote(remote)).toBeNull();
    }
  });

  it('strips only a TRAILING .git', () => {
    // A repository legitimately named `repo.github` must survive.
    expect(browsableRemote('git@github.com:owner/repo.github')).toBe(
      'https://github.com/owner/repo.github',
    );
  });
});

describe('productVersion', () => {
  const original = process.env.KROMA_VERSION;
  beforeEach(() => {
    delete process.env.KROMA_VERSION;
  });
  afterEach(() => {
    if (original === undefined) {
      delete process.env.KROMA_VERSION;
    } else {
      process.env.KROMA_VERSION = original;
    }
  });

  it('takes what CI stamped, above everything else', () => {
    process.env.KROMA_VERSION = '9.9.9';
    expect(productVersion(work)).toBe('9.9.9');
  });

  it('reads the repo’s single source of truth otherwise', () => {
    const root = join(work, 'repo-root');
    mkdirSync(join(root, 'server'), { recursive: true });
    writeFileSync(
      join(root, 'server', 'Cargo.toml'),
      '[package]\nname = "kroma-server"\nversion = "0.1.36"\nedition = "2021"\n',
    );
    expect(productVersion(root)).toBe('0.1.36');
  });

  it('takes the FIRST version key, not one from a dependency', () => {
    const root = join(work, 'repo-deps');
    mkdirSync(join(root, 'server'), { recursive: true });
    writeFileSync(
      join(root, 'server', 'Cargo.toml'),
      '[package]\nversion = "0.1.36"\n\n[dependencies]\nserde = { version = "1.0.200" }\n',
    );
    expect(productVersion(root)).toBe('0.1.36');
  });

  it('answers null when there is no Cargo.toml to read', () => {
    expect(productVersion(join(work, 'nowhere'))).toBeNull();
  });

  it('answers null for a Cargo.toml that declares no version', () => {
    const root = join(work, 'repo-unversioned');
    mkdirSync(join(root, 'server'), { recursive: true });
    writeFileSync(
      join(root, 'server', 'Cargo.toml'),
      '[package]\nname = "kroma-server"\nedition = "2021"\n',
    );
    expect(productVersion(root)).toBeNull();
  });
});

describe('collectBuildInfo', { timeout: 30_000 }, () => {
  afterEach(() => {
    delete process.env.KROMA_BUILD_DIRTY;
    delete process.env.KROMA_BUILD;
  });

  it('reports the commit, branch and remote of a real checkout', () => {
    const dir = project({ git: true, remote: 'git@github.com:owner/repo.git' });
    const info = collectBuildInfo(dir);

    expect(info.commit).toMatch(/^[0-9a-f]{7,}$/);
    expect(info.commitFull).toMatch(/^[0-9a-f]{40}$/);
    expect(info.commitFull?.startsWith(info.commit ?? '')).toBe(true);
    expect(info.branch).toBeTruthy();
    expect(info.repository).toBe('https://github.com/owner/repo');
  });

  it('reports a clean tree as clean, and a dirty one as dirty', () => {
    const dir = project({ git: true });
    expect(collectBuildInfo(dir).dirty).toBe(false);

    writeFileSync(join(dir, 'a.txt'), 'changed');
    expect(collectBuildInfo(dir).dirty).toBe(true);
  });

  it('believes a release pipeline that measured the checkout before stamping it', () => {
    const dir = project({ git: true });
    writeFileSync(join(dir, 'a.txt'), 'the version stamp');

    process.env.KROMA_BUILD_DIRTY = '0';

    expect(collectBuildInfo(dir).dirty).toBe(false);
  });

  it('still reports dirt the pipeline declared', () => {
    const dir = project({ git: true });

    process.env.KROMA_BUILD_DIRTY = '1';

    expect(collectBuildInfo(dir).dirty).toBe(true);
  });

  it('ignores a declaration it cannot read, and asks git instead', () => {
    const dir = project({ git: true });
    writeFileSync(join(dir, 'a.txt'), 'changed');

    process.env.KROMA_BUILD_DIRTY = 'yes';

    expect(collectBuildInfo(dir).dirty).toBe(true);
  });

  it('carries the build number CI stamped', () => {
    process.env.KROMA_BUILD = '3488516';

    expect(collectBuildInfo(project()).build).toBe(3488516);
  });

  it('reports no build number for a local build', () => {
    expect(collectBuildInfo(project()).build).toBeNull();
  });

  it.each(['0', 'abc', '-4', '1.5'])('reports no build number for a stamp of %s', (stamped) => {
    process.env.KROMA_BUILD = stamped;

    expect(collectBuildInfo(project()).build).toBeNull();
  });

  it('DEGRADES to null outside a checkout', () => {
    const dir = project({ git: false });
    const info = collectBuildInfo(dir);
    expect(info.commit).toBeNull();
    expect(info.commitFull).toBeNull();
    expect(info.branch).toBeNull();
    expect(info.repository).toBeNull();
    expect(info.dirty).toBe(false);
  });

  it('still reports the version and a build date outside a checkout', () => {
    const info = collectBuildInfo(project({ git: false }));
    expect(info.version).toBe('1.2.3');
    expect(() => new Date(info.buildDate).toISOString()).not.toThrow();
  });

  it('takes the version from the project’s own package.json', () => {
    expect(collectBuildInfo(project({ version: '4.5.6' })).version).toBe('4.5.6');
  });

  it('lets an override win, which is how a TV reports the PRODUCT version', () => {
    expect(collectBuildInfo(project({ version: '1.2.3' }), { version: '0.1.36' }).version).toBe(
      '0.1.36',
    );
  });

  it('ignores a nullish override, so a caller can pass one unconditionally', () => {
    const dir = project({ version: '1.2.3' });
    expect(collectBuildInfo(dir, { version: null }).version).toBe('1.2.3');
    expect(collectBuildInfo(dir, {}).version).toBe('1.2.3');
  });

  it('falls back to 0.0.0 when the package has no version', () => {
    made += 1;
    const dir = join(work, `proj-${made}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), '{}');
    expect(collectBuildInfo(dir).version).toBe('0.0.0');
  });

  it('never returns a repository URL holding a credential', () => {
    const dir = project({
      git: true,
      remote: 'https://x-access-token:ghs_SECRET@github.com/owner/repo',
    });
    expect(collectBuildInfo(dir).repository).toBe('https://github.com/owner/repo');
  });
});

describe('collectBuildInfo with declared git values', { timeout: 30_000 }, () => {
  const hash = 'abc1234';
  const full = 'abc1234def5678abc1234def5678abc1234def56';

  function declareCommit(): void {
    vi.stubEnv('KROMA_GIT_HASH', hash);
    vi.stubEnv('KROMA_GIT_HASH_FULL', full);
    vi.stubEnv('KROMA_GIT_BRANCH', 'fix/declared');
    vi.stubEnv('KROMA_GIT_REMOTE', 'git@github.com:owner/declared.git');
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reports what the build declared when there is no checkout to ask', () => {
    const dir = project({ git: false });

    declareCommit();

    expect(collectBuildInfo(dir)).toMatchObject({
      commit: hash,
      commitFull: full,
      branch: 'fix/declared',
      repository: 'https://github.com/owner/declared',
    });
  });

  it('believes the declaration over the checkout it runs in', () => {
    const dir = project({ git: true, remote: 'git@github.com:owner/checkout.git' });

    declareCommit();

    expect(collectBuildInfo(dir)).toMatchObject({
      commit: hash,
      commitFull: full,
      branch: 'fix/declared',
      repository: 'https://github.com/owner/declared',
    });
  });

  it('asks git when a declaration is blank, as an unset build arg can be', () => {
    const dir = project({ git: true, remote: 'git@github.com:owner/checkout.git' });

    vi.stubEnv('KROMA_GIT_HASH', '');
    vi.stubEnv('KROMA_GIT_HASH_FULL', '   ');
    vi.stubEnv('KROMA_GIT_BRANCH', '');
    vi.stubEnv('KROMA_GIT_REMOTE', '');

    const info = collectBuildInfo(dir);

    expect(info.commit).toMatch(/^[0-9a-f]{7,}$/);
    expect(info.commitFull).toMatch(/^[0-9a-f]{40}$/);
    expect(info.branch).toBeTruthy();
    expect(info.repository).toBe('https://github.com/owner/checkout');
  });

  it('drops a credential from a declared remote', () => {
    const dir = project({ git: false });

    vi.stubEnv('KROMA_GIT_REMOTE', 'https://x-access-token:ghs_SECRET@github.com/owner/repo');

    expect(collectBuildInfo(dir).repository).toBe('https://github.com/owner/repo');
  });

  it('takes the short hash and the full hash independently', () => {
    const dir = project({ git: false });

    vi.stubEnv('KROMA_GIT_HASH', hash);

    expect(collectBuildInfo(dir)).toMatchObject({ commit: hash, commitFull: null });
  });
});

describe('productMessage', () => {
  const repoRoot = join(import.meta.dirname, '..', '..');

  it('reads one message in the languages the product offers', () => {
    const texts = productMessage(repoRoot, 'push.unopened');

    expect(texts).toMatchObject({ en: 'New notification', fr: 'Nouvelle notification' });
  });

  it('refuses a message no catalog holds', () => {
    expect(() => productMessage(repoRoot, 'push.nothing')).toThrow('has no push.nothing');
  });
});
