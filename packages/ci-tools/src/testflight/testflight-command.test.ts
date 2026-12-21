import { afterEach, describe, expect, it, vi } from 'vitest';
import { readAscKey } from './asc-token';
import { testerCrashes } from './tester-crashes';
import { main } from './testflight-command';

vi.mock('../github/changed-files', () => ({ changedFiles: vi.fn() }));
vi.mock('./asc-token', () => ({ readAscKey: vi.fn(() => null) }));
vi.mock('./asc-client', () => ({ ascClient: vi.fn(() => ({ name: 'asc' })) }));
vi.mock('./beta-groups', () => ({ appId: vi.fn(() => Promise.resolve('app-1')) }));
vi.mock('./tester-crashes', () => ({
  testerCrashes: vi.fn(() => Promise.resolve([])),
  crashesReport: vi.fn((_found: unknown, days: number) => `report for ${days} days`),
}));

const KEY = { keyId: 'k', issuerId: 'i', privateKey: 'p' };

afterEach(() => {
  vi.unstubAllEnvs();
});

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

describe('testflight', () => {
  it('refuses a verb it does not know', async () => {
    await expect(main(['launch'])).rejects.toThrow(/usage: bun run ci testflight/);
    await expect(main([])).rejects.toThrow(/usage: bun run ci testflight/);
  });
});
