import { afterEach, describe, expect, it, vi } from 'vitest';
import { readAscKey } from '../testflight/asc-token';
import { main } from './app-store-command';
import { putShots } from './shots';
import { submitRelease } from './submit';
import { putSubtitle, putTexts } from './texts';
import { openVersion } from './versions';

vi.mock('../testflight/asc-token', () => ({ readAscKey: vi.fn(() => null) }));
vi.mock('../testflight/asc-client', () => ({ ascClient: vi.fn(() => ({ name: 'asc' })) }));
vi.mock('../testflight/beta-groups', () => ({ appId: vi.fn(async () => 'app-1') }));
vi.mock('./submit', () => ({
  submitRelease: vi.fn(async () => ({ rows: ['| ios | 1.2.3 (70) | sent |'], refused: [] })),
}));
vi.mock('./versions', () => ({
  openVersion: vi.fn(async (_asc: unknown, page: { platform: string }) =>
    page.platform === 'ios' ? { id: 'v-ios', name: '1.0', state: 'PREPARE_FOR_SUBMISSION' } : null,
  ),
}));
vi.mock('./texts', () => ({
  putTexts: vi.fn(async (_asc: unknown, _version: string, page: { locale: string }) => page.locale),
  putSubtitle: vi.fn(async (_asc: unknown, _app: string, line: { locale: string }) =>
    line.locale.startsWith('en'),
  ),
}));
vi.mock('./shots', () => ({ putShots: vi.fn(async () => 3) }));

const printed = () => {
  vi.stubEnv('GITHUB_STEP_SUMMARY', '');
  return vi.spyOn(console, 'log').mockImplementation(() => undefined);
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('app-store send', () => {
  it('sends every language of the open version and says what Apple would not take', async () => {
    vi.mocked(readAscKey).mockReturnValueOnce({ keyId: 'k', issuerId: 'i', privateKey: 'p' });
    const log = printed();

    await main(['send']);

    const text = String(log.mock.calls[0]?.[0]);
    expect(vi.mocked(openVersion).mock.calls.map((c) => c[1])).toEqual([
      { app: 'app-1', platform: 'ios' },
      { app: 'app-1', platform: 'tvos' },
    ]);
    expect(vi.mocked(putTexts).mock.calls.map((c) => [c[1], c[2].locale])).toEqual([
      ['v-ios', 'en-US'],
      ['v-ios', 'fr-FR'],
    ]);
    expect(vi.mocked(putShots).mock.calls.map((c) => c[1])).toEqual(['en-US', 'fr-FR']);
    expect(putSubtitle).toHaveBeenCalledTimes(2);
    expect(text).toContain('| ios | 1.0 | fr-FR | 3 of 10 |');
    expect(text).toContain('| tvos | no version open for changes | | |');
    expect(text).toContain('- Subtitle, fr-FR: no page open for changes');
    expect(text).toContain('- Subtitle, en-US: Your movies. Every screen.');
  });

  it('sends nothing without an App Store Connect key', async () => {
    const log = printed();

    await main(['send']);

    expect(log).toHaveBeenCalledWith('::notice::No App Store Connect key, so nothing is sent.');
    expect(openVersion).not.toHaveBeenCalled();
  });
});

describe('app-store submit', () => {
  const SUBMIT = ['submit', '--version', '1.2.3', '--build', '70'];
  const KEY = { keyId: 'k', issuerId: 'i', privateKey: 'p' };

  it('says what went to App Review', async () => {
    vi.mocked(readAscKey).mockReturnValueOnce(KEY);
    const log = printed();

    await main(SUBMIT);

    expect(submitRelease).toHaveBeenCalledWith({ name: 'asc' }, 'app-1', {
      version: '1.2.3',
      build: '70',
    });
    expect(String(log.mock.calls[0]?.[0])).toContain('| ios | 1.2.3 (70) | sent |');
  });

  it('fails when Apple refused a platform, after saying what went through', async () => {
    vi.mocked(readAscKey).mockReturnValueOnce(KEY);
    vi.mocked(submitRelease).mockResolvedValueOnce({
      rows: ['| ios | 1.2.3 (70) | sent |'],
      refused: ['An age rating is missing.'],
    });
    const log = printed();

    await expect(main(SUBMIT)).rejects.toThrow('An age rating is missing.');
    expect(String(log.mock.calls[0]?.[0])).toContain('| ios | 1.2.3 (70) | sent |');
  });

  it('fails without a key, a version or a build', async () => {
    printed();

    await expect(main(SUBMIT)).rejects.toThrow('needs an App Store Connect key');
    await expect(main(SUBMIT.slice(0, 3))).rejects.toThrow('usage: bun run ci app-store');
    await expect(main(['submit', ...SUBMIT.slice(3)])).rejects.toThrow(
      'usage: bun run ci app-store',
    );
    expect(submitRelease).not.toHaveBeenCalled();
  });
});

describe('app-store check', () => {
  it('counts the pictures of each page without asking Apple', async () => {
    const log = printed();

    await main(['check']);

    expect(String(log.mock.calls[0]?.[0])).toContain('| tvos | en-US | 6 |');
    expect(readAscKey).not.toHaveBeenCalled();
  });
});

describe('app-store', () => {
  it('refuses a verb it does not know', async () => {
    await expect(main(['publish'])).rejects.toThrow('usage: bun run ci app-store check|send');
    await expect(main([])).rejects.toThrow('usage: bun run ci app-store check|send');
  });
});
