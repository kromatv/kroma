import { describe, expect, it, vi } from 'vitest';
import type { Fetch } from '../../json-call';
import { hotfixLine, newestOf, releasesOnNpm, targetBranch } from './releases';

const RELEASES = ['0.1.9', '0.1.41', '0.1.40', '0.2.0', '0.10.0'];

const DOWN: Fetch = async () => new Response('', { status: 503 });

describe('releasesOnNpm', () => {
  it('asks npm for the SDK and leaves the canaries out', async () => {
    const versions = { '0.1.40': {}, '0.1.41-canary.7': {}, '0.1.41': {} };
    const fetcher = vi.fn<Fetch>(async () => Response.json({ versions }));

    expect(await releasesOnNpm(fetcher)).toEqual(['0.1.40', '0.1.41']);
    expect(fetcher.mock.lastCall?.[0]).toBe('https://registry.npmjs.org/@kromatv%2fsdk');
  });

  it('says when npm does not answer', async () => {
    await expect(releasesOnNpm(DOWN)).rejects.toThrow('answered 503 for @kromatv/sdk');
  });
});

describe('targetBranch', () => {
  it('is the base of a pull request, else the branch pushed, else main', () => {
    expect(targetBranch({ GITHUB_BASE_REF: 'release/0.2', GITHUB_REF_NAME: '12/merge' })).toBe(
      'release/0.2',
    );
    expect(targetBranch({ GITHUB_BASE_REF: '', GITHUB_REF_NAME: 'release/0.3' })).toBe(
      'release/0.3',
    );
    expect(targetBranch({})).toBe('main');
  });
});

describe('hotfixLine', () => {
  it('reads the line of a release branch, and none from another', () => {
    expect(hotfixLine('release/0.2')).toBe('0.2');
    expect(hotfixLine('release/0.2.1-notes')).toBeUndefined();
    expect(hotfixLine('main')).toBeUndefined();
  });
});

describe('newestOf', () => {
  it('picks the newest release, whatever the order', () => {
    expect(newestOf(RELEASES)).toBe('0.10.0');
  });

  it('picks the newest of one line', () => {
    expect(newestOf(RELEASES, '0.1')).toBe('0.1.41');
  });

  it('says when there is none', () => {
    expect(() => newestOf([])).toThrow('npm has no release of @kromatv/sdk');
    expect(() => newestOf(RELEASES, '0.3')).toThrow('npm has no release of @kromatv/sdk 0.3');
  });
});
