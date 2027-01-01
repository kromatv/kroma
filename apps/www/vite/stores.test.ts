import { createLogger, runnerImport } from 'vite';
import { describe, expect, it, vi } from 'vitest';

const fetchBody = vi.hoisted(() => vi.fn<(url: string) => Promise<string>>());

vi.mock('./fetch-body.ts', () => ({ fetchBody }));

import { storesPlugin } from './stores.ts';

const LISTING = 'https://play.google.com/store/apps/details?id=tv.kroma.app';

const served = async () => {
  const { module } = await runnerImport('virtual:kroma-stores', {
    configFile: false,
    customLogger: createLogger('silent'),
    plugins: [storesPlugin()],
  });
  return module;
};

describe('storesPlugin', () => {
  it('sees KROMA on Google Play once its page opens for everyone', async () => {
    fetchBody.mockResolvedValue(`<link rel="canonical" href="${LISTING}&amp;hl=en_US">`);

    const module = await served();

    expect(module).toMatchObject({ isOnGooglePlay: true });
    expect(fetchBody).toHaveBeenCalledWith(LISTING, expect.anything());
  });

  it('does not take a page that names no app for KROMA', async () => {
    fetchBody.mockResolvedValue('<title>Before you continue</title>');

    expect(await served()).toMatchObject({ isOnGooglePlay: false });
  });

  it('goes on with the files when Google does not know the app or does not answer', async () => {
    fetchBody.mockRejectedValue(new Error('play.google.com answered 404 Not Found'));

    expect(await served()).toMatchObject({ isOnGooglePlay: false });
  });
});
