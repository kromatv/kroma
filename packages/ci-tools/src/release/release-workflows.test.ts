import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { root } from '../root';

const WORKFLOWS = '.github/workflows';

const RELEASE_PIPELINE = readdirSync(join(root, WORKFLOWS))
  .filter((name) => name.startsWith('_release-'))
  .concat('release.yml', 'deploy.yml', 'public-stores.yml', 'desktop-autoupdate.yml');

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

  it('desktop-autoupdate.yml builds the app under the version its feed names', () => {
    const build = jobs(read('desktop-autoupdate.yml')).get('build');

    expect(build).toContain('KROMA_VERSION: ${{ needs.version.outputs.version }}');
    expect(build).toContain('KROMA_BUILD: ${{ needs.version.outputs.build }}');
  });
});

describe('release.yml', () => {
  const release = jobs(read('release.yml'));

  const jobsWith = (text: string) =>
    [...release].filter(([, body]) => body.includes(text)).map(([job]) => job);

  it('publishes to npm from one job, the only one npm trusts', () => {
    expect(jobsWith('ci npm publish')).toEqual(['npm']);
    expect(jobsWith('id-token: write # npm')).toEqual(['npm']);
    expect(release.get('npm')).toContain('environment:\n      name: npm\n');
  });

  it('publishes a build of main or of a version tag alone', () => {
    expect(release.get('npm')).toContain("needs.version.outputs.channel != 'none'");
  });

  it('builds nothing and runs no install script where it publishes', () => {
    const run = scripts(release.get('npm') ?? '').join('\n');

    expect(run).toContain('bun install --frozen-lockfile --ignore-scripts');
    expect(run).not.toMatch(/\bbuild\b|cargo|ci sdk/);
  });
});

describe('desktop-autoupdate.yml', () => {
  const workflow = read('desktop-autoupdate.yml');

  it('takes no input that could name another commit to sign', () => {
    expect(workflow).not.toMatch(/inputs\./);
  });

  it('checks out the commit the run was started on in every job', () => {
    expect(workflow).not.toMatch(/^\s+ref:/m);
  });
});
