import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseCommit } from './commits';
import { filesSince, heading } from './history';
import { main } from './version';

const { outputs } = vi.hoisted(() => ({ outputs: new Map<string, unknown>() }));

vi.mock('./history', () => ({
  heading: vi.fn(),
  filesSince: vi.fn(() => []),
  manifestVersion: () => '0.1.0',
}));

vi.mock('../github/actions', () => ({
  setOutput: (key: string, value: unknown) => outputs.set(key, value),
}));

function pushTo(branch: string, last: string | null, subject: string): void {
  const commit = parseCommit('sha', subject);
  vi.mocked(heading).mockReturnValue({
    last,
    commits: commit ? [commit] : [],
    version: last && '1.3.0',
  });
  vi.stubEnv('GITHUB_EVENT_NAME', 'push');
  vi.stubEnv('GITHUB_REF_TYPE', 'branch');
  vi.stubEnv('GITHUB_REF_NAME', branch);
}

beforeEach(() => {
  outputs.clear();
  vi.spyOn(console, 'log').mockReturnValue();
});

describe('the version of a push', () => {
  it('is what the commits make on main', () => {
    pushTo('main', '1.2.0', 'feat: a new page');

    main([]);

    expect(outputs.get('version')).toBe('1.3.0');
    expect(outputs.get('channel')).toBe('candidate');
  });

  it('is the next patch on a release branch', () => {
    pushTo('release/1.2', '1.2.0', 'fix: open at launch');

    main([]);

    expect(outputs.get('version')).toBe('1.2.1');
    expect(outputs.get('channel')).toBe('candidate');
    expect(filesSince).toHaveBeenCalledWith('v1.2.0');
  });

  it('is refused on a release branch cut before any release', () => {
    pushTo('release/1.2', null, 'fix: open at launch');

    expect(() => main([])).toThrow(/holds no v1\.2\.Z release/);
  });

  it('is the one of the server when nothing was released yet', () => {
    pushTo('main', null, 'fix: open at launch');

    main([]);

    expect(outputs.get('version')).toBe('0.1.0');
  });
});
