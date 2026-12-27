import { describe, expect, it, vi } from 'vitest';
import { readAscKey } from './asc-token';
import { feed } from './distribute';
import { testerCrashes } from './tester-crashes';
import { main } from './testflight-command';
import { uploadFate } from './upload-fate';

vi.mock('../github/changed-files', () => ({ changedFiles: vi.fn() }));
vi.mock('./asc-token', () => ({ readAscKey: vi.fn(() => null) }));
vi.mock('./asc-client', () => ({ ascClient: vi.fn(() => ({ name: 'asc' })) }));
vi.mock('./beta-groups', () => ({
  appId: vi.fn(() => Promise.resolve('app-1')),
  resolveGroup: vi.fn(() =>
    Promise.resolve({ id: 'group-1', attributes: { name: 'Canary', isInternalGroup: false } }),
  ),
}));
vi.mock('./distribute', () => ({ feed: vi.fn(), settled: vi.fn() }));
vi.mock('./tester-crashes', () => ({
  testerCrashes: vi.fn(() => Promise.resolve([])),
  crashesReport: vi.fn((_found: unknown, days: number) => `report for ${days} days`),
}));
vi.mock('./upload-fate', () => ({
  uploadFate: vi.fn((_asc: unknown, _app: string, platform: string) =>
    Promise.resolve({ platform, upload: '3675702 COMPLETE', build: 'none', refusal: null }),
  ),
}));

const KEY = { keyId: 'k', issuerId: 'i', privateKey: 'p' };

describe('testflight crashes', () => {
  it('prints the crashes shared in the days asked', async () => {
    vi.mocked(readAscKey).mockReturnValueOnce(KEY);
    vi.stubEnv('GITHUB_STEP_SUMMARY', '');
    const printed = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const before = Date.now();

    await main(['crashes', '--days', '3']);

    const [asc, app, sinceMs] = vi.mocked(testerCrashes).mock.calls[0] ?? [];
    expect(asc).toEqual({ name: 'asc' });
    expect(app).toBe('app-1');
    expect(before - 3 * 86_400_000 - (sinceMs ?? 0)).toBeLessThanOrEqual(0);
    expect(printed).toHaveBeenCalledWith('report for 3 days');
  });

  it('reads nothing without an App Store Connect key', async () => {
    const printed = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await main(['crashes']);

    expect(printed).toHaveBeenCalledWith(
      '::notice::No App Store Connect key, so no crash is read.',
    );
    expect(testerCrashes).not.toHaveBeenCalled();
  });

  it.each([['0'], ['1.5'], ['soon']])('refuses %s days', async (days) => {
    await expect(main(['crashes', '--days', days])).rejects.toThrow(/usage: bun run ci testflight/);
  });
});

describe('testflight feed', () => {
  it('prints which build each platform got', async () => {
    vi.mocked(readAscKey).mockReturnValueOnce(KEY);
    vi.stubEnv('GITHUB_STEP_SUMMARY', '');
    const printed = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.mocked(feed)
      .mockResolvedValueOnce({
        platform: 'IOS',
        build: '3675445',
        added: true,
        review: 'submitted',
        state: 'IN_BETA_TESTING',
      })
      .mockResolvedValueOnce({
        platform: 'TV_OS',
        build: null,
        added: false,
        review: 'not needed',
        state: null,
      });

    await main(['feed', '--group', 'Canary']);

    const text = printed.mock.calls.flat().join('\n');
    expect(text).toContain('| IOS | 3675445 | added | submitted, IN_BETA_TESTING |');
    expect(text).toContain('| TV_OS | none | | |');
  });

  it('gives out what it has, then fails when Apple refused the newest upload', async () => {
    vi.mocked(readAscKey).mockReturnValueOnce(KEY);
    vi.stubEnv('GITHUB_STEP_SUMMARY', '');
    const printed = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.mocked(feed).mockResolvedValue({
      platform: 'TV_OS',
      build: '3668499',
      added: false,
      review: 'not needed',
      state: 'IN_BETA_TESTING',
    });
    vi.mocked(uploadFate).mockResolvedValueOnce({
      platform: 'IOS',
      upload: '3675702 FAILED',
      build: '3668499 VALID',
      refusal: 'Apple refused IOS build 3675702: 90683',
    });

    await expect(main(['feed', '--group', 'Canary'])).rejects.toThrow(
      'Apple refused IOS build 3675702: 90683',
    );

    const text = printed.mock.calls.flat().join('\n');
    expect(text).toContain('| TV_OS | 3668499 | already there |');
    expect(text).toContain('| IOS | 3675702 FAILED | 3668499 VALID |');
  });
});

describe('testflight', () => {
  it('refuses a verb it does not know', async () => {
    await expect(main(['launch'])).rejects.toThrow(/usage: bun run ci testflight/);
    await expect(main([])).rejects.toThrow(/usage: bun run ci testflight/);
  });
});
