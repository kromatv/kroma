import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Commit } from '../release/commits';
import { commitsSince, heading } from '../release/history';
import { CANARY_MARKER, main } from './notes-command';
import { draftCanary, draftRelease } from './notes-model';

const repo = await vi.hoisted(async () => {
  const { TempRoot } = await import('../temp-root.fixture');
  return new TempRoot();
});

vi.mock('bun', () => ({ $: vi.fn() }));
vi.mock('../root', () => ({ root: repo.path }));
vi.mock('../release/history', () => ({
  heading: vi.fn(),
  commitsSince: vi.fn(),
  commitOf: (ref: string) => `sha-of-${ref}`,
}));
vi.mock('./notes-model', () => ({ draftCanary: vi.fn(), draftRelease: vi.fn() }));

const feature: Commit = {
  sha: 'abcdef0123',
  type: 'feat',
  scope: null,
  text: 'play it',
  pr: 7,
  breaking: false,
};
const EN = '## New\n\n### Play it\n\nIt plays.';
const FR = '## Nouveautés\n\n### Lire\n\nÇa lit.';

const logged = () => vi.mocked(console.log).mock.calls.flat();

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubEnv('GITHUB_OUTPUT', '');
  vi.stubEnv('GITHUB_STEP_SUMMARY', '');
  vi.mocked(heading).mockReturnValue({ last: '0.1.0', commits: [feature], version: '0.2.0' });
  vi.mocked(commitsSince).mockReturnValue([feature]);
  vi.mocked(draftRelease).mockResolvedValue(null);
  vi.mocked(draftCanary).mockResolvedValue(null);
  repo.write({ 'releases/README.md': '' });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  repo.empty();
});

describe('bun run ci notes', () => {
  it('writes the drafted notes for the version the commits make, marked as a draft', async () => {
    vi.mocked(draftRelease).mockResolvedValue({
      en: `${EN}\n\n`,
      fr: FR,
      leftOut: ['#8: internal'],
      blockers: [],
    });

    await main(['--review', repo.at('review.md')]);

    expect(draftRelease).toHaveBeenCalledWith('0.2.0', [feature]);
    expect(repo.read('releases/0.2.0/en.md')).toBe(`${EN}\n`);
    expect(repo.read('releases/0.2.0/fr.md')).toBe(`${FR}\n`);
    expect(JSON.parse(repo.read('releases/0.2.0/release.json'))).toEqual({ draft: true });
    expect(repo.read('review.md')).toBe(
      [
        '### Left out\n\n- #8: internal\n',
        '### Checks a pull request asked for that nothing shows were done\n\n- none\n',
      ].join('\n'),
    );
    expect(logged()).toEqual([
      'version=0.2.0',
      'Drafted releases/0.2.0: en.md by the model, fr.md by the model.',
    ]);
  });

  it('writes the subjects when no model answered, and says so to the reviewer', async () => {
    await main(['--review', repo.at('review.md')]);

    expect(repo.read('releases/0.2.0/en.md')).toContain('### play it');
    expect(repo.read('review.md')).toBe('Drafted from the commit subjects: no model answered.\n');
    expect(logged()[1]).toContain('en.md from the subjects, fr.md from the subjects');
  });

  it('replaces only the language whose headings are wrong', async () => {
    vi.mocked(draftRelease).mockResolvedValue({ en: EN, fr: EN, leftOut: [], blockers: [] });

    await main([]);

    expect(logged()[1]).toContain('en.md by the model, fr.md from the subjects');
    expect(console.warn).toHaveBeenCalledWith(
      "::warning::drafted fr.md rejected: unknown heading '## New'",
    );
  });

  it('refuses to replace notes a person wrote, unless it is forced', async () => {
    repo.write({ 'releases/0.3.0/en.md': 'mine' });

    await expect(main(['--version', '0.3.0'])).rejects.toThrow(
      'releases/0.3.0 is hand-written; pass --force to replace it',
    );
    expect(repo.read('releases/0.3.0/en.md')).toBe('mine');

    await main(['--version', '0.3.0', '--force', '--to', 'v0.3.0']);

    expect(heading).toHaveBeenLastCalledWith('v0.3.0', '0.3.0');
    expect(repo.read('releases/0.3.0/en.md')).toContain('### play it');
  });

  it('has nothing to write when no commit is releasable', async () => {
    vi.mocked(heading).mockReturnValue({ last: '0.1.0', commits: [], version: '0.1.0' });

    await expect(main([])).rejects.toThrow('nothing releasable since v0.1.0');
  });
});

describe('bun run ci notes --canary', () => {
  it('writes the canary body, ending on the commit it was written for', async () => {
    vi.mocked(draftCanary).mockResolvedValue('Try the player.\n');

    await main(['--canary', repo.at('canary.md')]);

    expect(commitsSince).toHaveBeenCalledWith('HEAD~1', 'HEAD');
    expect(repo.read('canary.md')).toMatch(
      new RegExp(
        `\\n\\n## In the newest build\\n\\nTry the player\\.\\n\\n<!-- ${CANARY_MARKER}: sha-of-HEAD -->\\n$`,
      ),
    );
    expect(logged()).toEqual(['Try the player.']);
  });

  it('asks no model when nobody could notice the change', async () => {
    vi.mocked(commitsSince).mockReturnValue([{ ...feature, type: 'chore' }]);

    await main(['--canary', repo.at('canary.md'), '--since', 'abc', '--to', 'def']);

    expect(commitsSince).toHaveBeenCalledWith('abc', 'def');
    expect(draftCanary).not.toHaveBeenCalled();
    expect(repo.read('canary.md')).toContain('Maintenance only.');
  });

  it('lists the subjects when no model answered', async () => {
    await main(['--canary', repo.at('canary.md')]);

    expect(repo.read('canary.md')).toContain('- play it (#7)');
  });
});
