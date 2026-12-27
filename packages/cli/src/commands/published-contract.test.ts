import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contractOf } from './point.fixture';
import { publishedContract } from './published-contract';
import { catalogOf } from './published-contract.fixture';

const ENGINES = 'tv.acme.engines';

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('publishedContract', () => {
  it("reads the definer's own contract out of the bundle the catalog names", async () => {
    catalogOf({ [ENGINES]: contractOf(ENGINES, 3) });

    const read = await publishedContract(ENGINES);

    expect(read?.path).toBe('tv.acme.engines 0.1.0');
    expect(read?.problems).toEqual([]);
    expect(read?.file?.points.client?.revision).toBe(3);
  });

  it('has nothing for a module the catalog does not list, and for one that defines no point', async () => {
    catalogOf({ [ENGINES]: null });

    const unlisted = await publishedContract('tv.acme.gone');
    const pointless = await publishedContract(ENGINES);

    expect([unlisted, pointless]).toEqual([null, null]);
  });

  it('refuses a bundle whose bytes are not the ones the catalog names', async () => {
    catalogOf({ [ENGINES]: contractOf(ENGINES) }, (bytes) => Uint8Array.of(...bytes, 0));

    await expect(publishedContract(ENGINES)).rejects.toThrow('its checksum differs');
  });

  it('says which bundle did not answer', async () => {
    catalogOf({ [ENGINES]: contractOf(ENGINES) });
    const served = fetch;
    vi.stubGlobal('fetch', async (url: string) =>
      url.endsWith('.kmod') ? new Response('', { status: 503 }) : served(url),
    );

    await expect(publishedContract(ENGINES)).rejects.toThrow('tv.acme.engines.kmod: HTTP 503');
  });
});
