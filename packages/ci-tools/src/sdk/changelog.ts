import { $ } from 'bun';

const PULLS = 'https://github.com/kromatv/kroma/pull';

/** The release before the first the SDK was on npm for. */
const BEFORE_NPM = 'v0.1.38';

const RELEASE = /^v\d+\.\d+\.\d+$/;

/** The scopes whose changes reach the author of a module. */
const TITLE = /^(feat|fix|perf)\((?:sdk|cli|kit|modules)\)(!?): (.+?)(?: \(#(\d+)\))?$/;

const HEADINGS = { breaking: 'Breaking', feat: 'New', fix: 'Fixed', perf: 'Faster' };

interface Range {
  version: string;
  from: string;
  to: string;
}

function entryOf(title: string): { kind: string; line: string } | null {
  const match = TITLE.exec(title);
  if (match === null) {
    return null;
  }
  const [, type = '', breaking, text, pull] = match;
  const link = pull ? ` ([#${pull}](${PULLS}/${pull}))` : '';
  return {
    kind: breaking ? 'breaking' : type,
    line: `- ${text}${link}`,
  };
}

/** One release's section, from the titles of its commits, or nothing when none
 *  of them concerns a module. */
export function sectionOf(version: string, titles: readonly string[]): string {
  const entries = titles.map(entryOf).filter((entry) => entry !== null);
  const groups = Object.entries(HEADINGS).flatMap(([kind, heading]) => {
    const lines = entries.filter((entry) => entry.kind === kind).map(({ line }) => line);
    return lines.length > 0 ? [`### ${heading}\n\n${lines.join('\n')}\n`] : [];
  });
  return groups.length > 0 ? `## ${version}\n\n${groups.join('\n')}` : '';
}

async function rangesIn(repo: string, version: string): Promise<Range[]> {
  const listed = await $`git tag --list 'v*' --sort=version:refname`.cwd(repo).text();
  const releases = listed.split('\n').filter((tag) => RELEASE.test(tag));
  const at = releases.indexOf(BEFORE_NPM);
  if (at === -1) {
    throw new Error(`the SDK's changelog needs the release tags from ${BEFORE_NPM} on: fetch them`);
  }
  const [prepared = version] = version.split('-');
  const ends = [...releases.slice(at + 1), 'HEAD'];
  return ends.map((to, index) => ({
    version: to === 'HEAD' ? prepared : to.slice(1),
    from: releases[at + index] ?? BEFORE_NPM,
    to,
  }));
}

/** What each release changed for a module, newest first, read from the titles
 *  of the commits since the SDK is on npm. What no release holds yet is under
 *  the one `version` belongs to. */
export async function changelog(repo: string, version: string): Promise<string> {
  const sections = await Promise.all(
    (await rangesIn(repo, version)).map(async ({ version: release, from, to }) => {
      const log = await $`git log --format=%s ${from}..${to}`.cwd(repo).text();
      return sectionOf(release, log.split('\n'));
    }),
  );
  const intro =
    '# Changelog\n\nWhat each release changed for a module. `kroma upgrade` prints the part between two versions.\n';
  return [intro, ...sections.reverse().filter(Boolean)].join('\n');
}
