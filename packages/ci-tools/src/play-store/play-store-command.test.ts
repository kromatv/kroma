import { afterEach, describe, expect, it, vi } from 'vitest';
import { playToken, readPlayAccount } from './play-token';
import { main } from './play-store-command';
import { release, underReview } from './production';

vi.mock('./play-token', () => ({
  readPlayAccount: vi.fn(() => null),
  playToken: vi.fn(async () => 'granted'),
}));
vi.mock('./play-client', () => ({ playClient: vi.fn((token: string) => ({ token })) }));
vi.mock('./production', () => ({
  PRODUCTION: { phone: 'production', tv: 'tv:production' },
  release: vi.fn(async () => undefined),
  underReview: vi.fn(async () => false),
}));
vi.mock('../release/store-notes', () => ({
  storeNotes: vi.fn((_root: string, _version: string, screen: string) => [
    { locale: 'en-US', text: `news for the ${screen}` },
  ]),
}));

const ACCOUNT = { client_email: 'e', private_key: 'k' };
const RELEASE = [
  'release',
  '--version',
  '1.2.3',
  '--mobile',
  'm.aab',
  '--mobile-code',
  '700',
  '--tv',
  't.aab',
  '--tv-code',
  '701',
];

const printed = () => {
  vi.stubEnv('GITHUB_STEP_SUMMARY', '');
  vi.stubEnv('GITHUB_OUTPUT', '');
  return vi.spyOn(console, 'log').mockImplementation(() => undefined);
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('play-store release', () => {
  it('releases the phone and the television, each under its own version code', async () => {
    vi.mocked(readPlayAccount).mockReturnValueOnce(ACCOUNT);
    const log = printed();

    await main(RELEASE);

    expect(playToken).toHaveBeenCalledWith(ACCOUNT);
    expect(release).toHaveBeenCalledWith({ token: 'granted' }, [
      {
        track: 'production',
        versionCode: 700,
        file: 'm.aab',
        name: 'KROMA 1.2.3 mobile',
        notes: [{ locale: 'en-US', text: 'news for the phone' }],
      },
      {
        track: 'tv:production',
        versionCode: 701,
        file: 't.aab',
        name: 'KROMA 1.2.3 Android TV',
        notes: [{ locale: 'en-US', text: 'news for the tv' }],
      },
    ]);
    expect(String(log.mock.calls[0]?.[0])).toContain(
      '| tv:production | KROMA 1.2.3 Android TV | 701 |',
    );
  });

  it('fails without a service account rather than pass for a release', async () => {
    printed();

    await expect(main(RELEASE)).rejects.toThrow(
      'A public release on Google Play needs PLAY_SERVICE_ACCOUNT_JSON.',
    );
    expect(release).not.toHaveBeenCalled();
  });

  it.each([['--version'], ['--mobile'], ['--mobile-code'], ['--tv'], ['--tv-code']])(
    'asks for %s',
    async (missing) => {
      const at = RELEASE.indexOf(missing);
      const rest = RELEASE.filter((_, i) => i < at || i > at + 1);

      await expect(main(rest)).rejects.toThrow('usage: bun run ci play-store');
    },
  );
});

describe('play-store reviewing', () => {
  it.each([
    [true, 'reviewing=true'],
    [false, 'reviewing=false'],
  ])('asks about both public tracks: %s', async (tv, line) => {
    vi.mocked(readPlayAccount).mockReturnValueOnce(ACCOUNT);
    vi.mocked(underReview).mockResolvedValueOnce(false).mockResolvedValueOnce(tv);
    const log = printed();

    await main(['reviewing']);

    expect(vi.mocked(underReview).mock.calls.map((c) => c[1])).toEqual([
      'production',
      'tv:production',
    ]);
    expect(log).toHaveBeenLastCalledWith(line);
    expect(log).toHaveBeenCalledTimes(tv ? 2 : 1);
  });

  it('is false without a service account', async () => {
    const log = printed();

    await main(['reviewing']);

    expect(log.mock.calls).toEqual([
      ['::notice::No Google Play service account, so Google Play is left alone.'],
      ['reviewing=false'],
    ]);
  });
});

describe('play-store', () => {
  it('refuses a verb it does not know', async () => {
    await expect(main(['publish'])).rejects.toThrow('usage: bun run ci play-store');
    await expect(main([])).rejects.toThrow('usage: bun run ci play-store');
  });
});
