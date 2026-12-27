import { describe, expect, it } from 'vitest';
import { catchUp, textsAt } from './branch';
import { fakeGitHub, sha } from './test-support';

describe('catchUp', () => {
  it('fails when the branch is gone once the merge is made', async () => {
    const gh = fakeGitHub({ routes: { 'POST /repos/o/r/merges': () => null } });

    const caughtUp = catchUp({ gh, repo: 'o/r' }, 'lingua/en', sha('a'));

    await expect(caughtUp).rejects.toThrow('branch lingua/en vanished');
  });
});

describe('textsAt', () => {
  it('leaves out a file GitHub gives no text for', async () => {
    const gh = fakeGitHub({ routes: {}, paths: { [`${sha('a')}:en/nav.json`]: sha('b') } });

    const texts = await textsAt({ gh, repo: 'o/r' }, sha('a'), {
      paths: ['en/nav.json', 'en/gone.json'],
      known: new Map(),
    });

    expect(texts.size).toBe(0);
  });
});
