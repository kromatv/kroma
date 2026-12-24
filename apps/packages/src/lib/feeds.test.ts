import { describe, expect, it } from 'vitest';
import type { Entry } from './catalog-entry';
import { entry, info } from './entry.fixture';
import { FEEDS } from './feeds';

async function answer(target: string, entries: Entry[]): Promise<unknown> {
  const url = new URL(target, 'https://pkg.kroma.tv');
  const catalog = { fetchedAt: '2026-07-01T00:00:00Z', repo: 'kromatv/kroma', entries };
  return FEEDS.get(url.pathname)?.(catalog, { request: new Request(url), url });
}

const BETA = '/?arch=x86_64&major=7&package_update_channel=beta';

const canary = (spkName: string) =>
  entry({ channel: 'canary', spkName, spkUrl: 'https://example/canary.spk' });

describe('the package center feed', () => {
  it('offers a beta subscriber the released package when the canary is no newer', async () => {
    const entries = [canary('kroma-0.1.25-3439372-x86_64.spk'), entry()];

    expect(await answer(BETA, entries)).toMatchObject({ packages: [{ link: entry().spkUrl }] });
  });

  it('offers a beta subscriber the canary when it is ahead', async () => {
    const entries = [canary('kroma-0.1.26-1-x86_64.spk'), entry()];

    expect(await answer(BETA, entries)).toMatchObject({
      packages: [{ link: 'https://example/canary.spk' }],
    });
  });

  it('offers a beta subscriber whichever of the two exists', async () => {
    const only = canary('kroma-0.1.20-1-x86_64.spk');

    expect(await answer(BETA, [only])).toMatchObject({ packages: [{ link: only.spkUrl }] });
    expect(await answer(BETA, [entry()])).toMatchObject({ packages: [{ link: entry().spkUrl }] });
    expect(await answer(BETA, [])).toEqual({ packages: [] });
  });
});

describe('/all.json', () => {
  it('reads the size off the sidecar, zero included, and off the package without one', async () => {
    const entries = [entry({ info: { ...info, size: 0 } }), entry()];

    expect(await answer('/all.json', entries)).toMatchObject({
      packages: [
        { size: 0, md5: 'abc123' },
        { size: 1048576, md5: undefined },
      ],
    });
  });
});
