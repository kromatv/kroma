import { afterEach, describe, expect, it, vi } from 'vitest';
import { readAscKey } from '../testflight/asc-token';
import { main } from './app-store-command';
import { putShots } from './shots';
import { openVersion, putSubtitle, putTexts } from './texts';

vi.mock('../testflight/asc-token', () => ({ readAscKey: vi.fn(() => null) }));
vi.mock('../testflight/asc-client', () => ({ ascClient: vi.fn(() => ({ name: 'asc' })) }));
vi.mock('../testflight/beta-groups', () => ({ appId: vi.fn(async () => 'app-1') }));
vi.mock('./texts', () => ({
  openVersion: vi.fn(async (_asc: unknown, _app: string, platform: string) =>
    platform === 'ios' ? { id: 'v-ios', name: '1.0' } : null,
  ),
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
    expect(vi.mocked(openVersion).mock.calls.map((c) => c[2])).toEqual(['ios', 'tvos']);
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

    expect(log).toHaveBeenCalledWith(
      '::notice::No App Store Connect key, so the listing is not sent.',
    );
    expect(openVersion).not.toHaveBeenCalled();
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
