import { describe, expect, it } from 'vitest';
import { nextVersion, startingVersion } from './next-version';

const fix = { subject: 'fix(vpn): reconnect after a dropped tunnel (#12)', body: '' };
const feat = { subject: 'feat(vpn): pick the exit country (#13)', body: '' };
const bang = { subject: 'feat(vpn)!: settings move to the core (#14)', body: '' };
const footer = { subject: 'refactor: one client', body: 'BREAKING CHANGE: the old point is gone' };
const prose = { subject: 'Update README', body: '' };

describe('nextVersion', () => {
  it.each([
    { bump: 'the patch for a fix below 1.0', published: '0.4.38', commits: [fix], next: '0.4.39' },
    {
      bump: 'the patch for a feature below 1.0, so a caret range keeps holding',
      published: '0.4.38',
      commits: [fix, feat],
      next: '0.4.39',
    },
    {
      bump: 'the minor for a breaking subject below 1.0',
      published: '0.4.38',
      commits: [fix, bang],
      next: '0.5.0',
    },
    {
      bump: 'the minor for a breaking footer below 1.0',
      published: '0.4.38',
      commits: [footer],
      next: '0.5.0',
    },
    {
      bump: 'the minor for a feature from 1.0 on',
      published: '1.2.3',
      commits: [fix, feat],
      next: '1.3.0',
    },
    {
      bump: 'the major for a breaking change from 1.0 on',
      published: '1.2.3',
      commits: [feat, bang],
      next: '2.0.0',
    },
    {
      bump: 'the patch for a bundle that moved with no commit of its own',
      published: '1.2.3',
      commits: [],
      next: '1.2.4',
    },
    {
      bump: 'the patch for commits that are not conventional',
      published: '0.1.0',
      commits: [prose],
      next: '0.1.1',
    },
  ])('bumps $bump', ({ published, commits, next }) => {
    expect(nextVersion(published, commits)).toBe(next);
  });

  it('refuses a published prerelease, which has no next version of its own', () => {
    expect(() => nextVersion('0.2.0-beta.1', [fix])).toThrow(/write it in module.json/);
  });
});

describe('startingVersion', () => {
  it.each([
    {
      from: 'the published version when module.json is behind it',
      authored: '0.4.30',
      published: '0.4.38',
      start: '0.4.38',
    },
    {
      from: 'a later version written in module.json by hand',
      authored: '1.0.0',
      published: '0.4.38',
      start: '1.0.0',
    },
    {
      from: 'module.json for a module nothing has published',
      authored: '0.1.0',
      published: undefined,
      start: '0.1.0',
    },
    {
      from: 'module.json when the published version cannot be ordered',
      authored: '0.1.0',
      published: 'latest',
      start: '0.1.0',
    },
  ])('starts from $from', ({ authored, published, start }) => {
    expect(startingVersion(authored, published)).toBe(start);
  });
});
