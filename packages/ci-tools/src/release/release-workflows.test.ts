import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { root } from '../root';

const WORKFLOWS = '.github/workflows';

const RELEASE_PIPELINE = readdirSync(join(root, WORKFLOWS))
  .filter((name) => name.startsWith('_release-'))
  .concat('release.yml', 'deploy.yml', 'public-stores.yml', '_desktop-canary.yml');

function read(name: string): string {
  return readFileSync(join(root, WORKFLOWS, name), 'utf8');
}

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function blockBelow(lines: string[], start: number, indent: number): string {
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.trim() !== '' && indentOf(line) <= indent);
  return rest.slice(0, end === -1 ? rest.length : end).join('\n');
}

function scripts(text: string): string[] {
  const lines = text.split('\n');
  return lines.flatMap((line, index) => {
    const key = /^(\s*(?:- )?)(?:run|script): ?(.*)$/.exec(line);
    if (!key) {
      return [];
    }
    const value = key[2] ?? '';
    return /^[|>][-+]?$/.test(value) ? [blockBelow(lines, index, (key[1] ?? '').length)] : [value];
  });
}

function jobs(text: string): Map<string, string> {
  const lines = text.split('\n');
  const start = lines.indexOf('jobs:');
  return new Map(
    lines.flatMap((line, index) => {
      const job = index > start ? /^ {2}([\w-]+):$/.exec(line) : null;
      return job?.[1] ? [[job[1], blockBelow(lines, index, 2)] as const] : [];
    }),
  );
}

describe('the release pipeline', () => {
  it.each(RELEASE_PIPELINE)(
    '%s hands a computed value to a script through the environment, never as script text',
    (name) => {
      const interpolated = scripts(read(name)).filter((script) =>
        /\$\{\{(?!\s*(?:matrix|runner)\.)/.test(script),
      );

      expect(interpolated).toEqual([]);
    },
  );
});

describe('the apps of a release', () => {
  const APPS = ['androidtv', 'appletv', 'desktop', 'mobile', 'tv'];

  it.each(APPS)('_release-%s.yml gives every job the version and the build of the run', (app) => {
    const lines = read(`_release-${app}.yml`).split('\n');

    const env = blockBelow(lines, lines.indexOf('env:'), 0);

    expect(env).toMatch(/^ {2}KROMA_VERSION: \$\{\{ inputs\.(?:version|triplet) \}\}$/m);
    expect(env).toMatch(/^ {2}KROMA_BUILD: \$\{\{ inputs\.build \}\}$/m);
  });

  it('_desktop-canary.yml builds the app under the version its feed names', () => {
    const canary = jobs(read('_desktop-canary.yml'));

    expect(canary.get('app')).toContain('version: ${{ needs.version.outputs.version }}');
    expect(canary.get('app')).toContain('build: ${{ needs.version.outputs.build }}');
    expect(canary.get('publish')).toContain('VERSION: ${{ needs.version.outputs.version }}');
  });
});

describe('release.yml', () => {
  const release = jobs(read('release.yml'));

  const NOT_A_HOTFIX = "&& !startsWith(github.ref, 'refs/heads/release/')";

  const jobsWith = (text: string) =>
    [...release].filter(([, body]) => body.includes(text)).map(([job]) => job);

  it('publishes to npm from one job, the only one npm trusts', () => {
    expect(jobsWith('ci npm publish')).toEqual(['npm']);
    expect(jobsWith('id-token: write # npm')).toEqual(['npm']);
    expect(release.get('npm')).toContain('environment:\n      name: npm\n');
  });

  it('publishes a build of main or of a version tag alone', () => {
    const npm = release.get('npm');

    expect(npm).toContain("needs.version.outputs.channel != 'none'");
    expect(npm).toContain(NOT_A_HOTFIX);
  });

  it('leaves the canary channel to main', () => {
    expect(release.get('canary')).toContain(NOT_A_HOTFIX);
  });

  it('builds nothing for the push that cuts a release branch', () => {
    expect(release.get('version')).toContain('if: ${{ !github.event.created }}');
  });

  it('builds nothing and runs no install script where it publishes', () => {
    const run = scripts(release.get('npm') ?? '').join('\n');

    expect(run).toContain('bun install --frozen-lockfile --ignore-scripts');
    expect(run).not.toMatch(/\bbuild\b|cargo|ci sdk/);
  });
});

describe('a hotfix', () => {
  const ON_A_RELEASE_BRANCH = "startsWith(github.ref, 'refs/heads/release/')";

  it.each(['release.yml', 'synology.yml'])('is built by a push to its branch in %s', (name) => {
    expect(read(name)).toContain("push:\n    branches: [main, 'release/**']\n");
  });

  it.each(['androidtv', 'appletv', 'desktop', 'mobile', 'play'])(
    'is signed in _release-%s.yml as main is',
    (app) => {
      const names = read(`_release-${app}.yml`)
        .split('\n')
        .filter((line) => line.includes("'release' || ''"));

      expect(names).not.toEqual([]);
      expect(names.filter((line) => !line.includes(ON_A_RELEASE_BRANCH))).toEqual([]);
    },
  );

  it('pushes its server image under its version and leaves latest to main', () => {
    const tags = read('synology.yml')
      .split('\n')
      .filter((line) => line.includes('type=raw'));

    expect(tags).toHaveLength(2);
    expect(tags[0]).toContain('value=latest,enable={{is_default_branch}}');
    expect(tags[1]).toContain(ON_A_RELEASE_BRANCH);
  });

  it('leaves the canary package to main', () => {
    expect(jobs(read('synology.yml')).get('publish-canary')).toContain(
      "github.ref == 'refs/heads/main'",
    );
  });
});

describe('_release-desktop.yml', () => {
  const desktop = jobs(read('_release-desktop.yml'));

  it('keeps every secret out of the jobs that run what they built or installed', () => {
    const holders = [...desktop]
      .filter(([, body]) => body.includes('secrets.'))
      .map(([job]) => job);

    expect(holders).toEqual(['sign']);
    expect(desktop.get('sign')).not.toContain('bun install');
  });

  it('signs a build of main or of a release branch alone', () => {
    expect(desktop.get('sign')).toContain(
      "if: github.ref == 'refs/heads/main' || startsWith(github.ref, 'refs/heads/release/')",
    );
  });

  it('gives a release the stable feed and a canary the other one', () => {
    expect(jobs(read('release.yml')).get('desktop')).toContain('feed: stable');
    expect(jobs(read('_desktop-canary.yml')).get('app')).toContain('feed: canary');
  });
});
