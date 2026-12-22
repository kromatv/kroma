import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Commit } from '../release/commits';
import { brief, subject } from './pull-request-brief';

const commit = (over: Partial<Commit> = {}): Commit => ({
  sha: 'abc',
  type: 'feat',
  scope: null,
  text: 'play it',
  pr: 7,
  breaking: false,
  ...over,
});

const refused = () => {
  throw new Error('no login');
};
const answering = (pr: unknown) => () => JSON.stringify(pr);

afterEach(() => vi.restoreAllMocks());

describe('subject', () => {
  it('writes the squash title back', () => {
    expect(subject(commit())).toBe('feat: play it');
    expect(subject(commit({ type: 'fix', scope: 'tv', breaking: true }))).toBe('fix(tv)!: play it');
  });
});

describe('brief', () => {
  it('reads the title, the body and the files of the pull request', () => {
    const pr = { title: 'Play it', body: 'Why', files: [{ path: 'a.ts' }, { path: 'b.ts' }] };
    const view = vi.fn(answering(pr));

    const read = brief(commit(), view);

    expect(read).toEqual({
      subject: 'feat: play it',
      pr: 7,
      title: 'Play it',
      body: 'Why',
      files: ['a.ts', 'b.ts'],
    });
    expect(view).toHaveBeenCalledWith(7);
  });

  it('keeps the start of a long pull request', () => {
    const files = Array.from({ length: 41 }, (_, i) => ({ path: `${i}.ts` }));
    const read = brief(commit(), answering({ title: 'Big', body: 'x'.repeat(4001), files }));

    expect(read.body).toHaveLength(4000);
    expect(read.files).toHaveLength(40);
  });

  it('reads a pull request with no body and no files', () => {
    const read = brief(commit(), answering({ title: 'Bare', body: null }));

    expect(read).toMatchObject({ body: '', files: [] });
  });

  it('gives the subject alone to a commit with no pull request', () => {
    const view = vi.fn(answering({}));

    expect(brief(commit({ pr: null }), view)).toEqual({ subject: 'feat: play it', pr: null });
    expect(view).not.toHaveBeenCalled();
  });

  it('falls back on the subject, and warns, when the pull request cannot be read', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(brief(commit(), refused)).toEqual({ subject: 'feat: play it', pr: 7 });
    expect(warned.mock.calls[0]?.[0]).toContain('PR #7 could not be read');
  });
});
