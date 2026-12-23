import { describe, expect, it, vi } from 'vitest';
import { finishDev } from './dev';

const KEPT = { throwaway: false };
const loop = () => ({ request: vi.fn(), idle: vi.fn(() => Promise.resolve()) });

describe('finishDev', () => {
  it('installs the UI the page was shown when the installed copy lacks it', async () => {
    const dev = loop();
    vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await finishDev(dev, { stop: () => Promise.resolve(true) }, KEPT);

    expect(dev.request).toHaveBeenCalledWith(['ui']);
    expect(dev.idle).toHaveBeenCalled();
  });

  it('only waits for the builds when nothing was shown live', async () => {
    const dev = loop();

    await finishDev(dev, { stop: () => Promise.resolve(false) }, KEPT);
    await finishDev(dev, null, KEPT);

    expect(dev.request).not.toHaveBeenCalled();
    expect(dev.idle).toHaveBeenCalledTimes(2);
  });

  it('installs nothing on a throwaway server, which stops with kroma dev', async () => {
    const dev = loop();

    await finishDev(dev, { stop: () => Promise.resolve(true) }, { throwaway: true });

    expect(dev.request).not.toHaveBeenCalled();
    expect(dev.idle).toHaveBeenCalled();
  });
});
