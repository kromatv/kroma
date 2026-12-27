import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { ArtVault } from './art-vault';
import { fakeDisk } from './art-disk.fixture';
import { catalogueClient, filmCard, seriesCard } from './catalogue.fixture';

vi.mock('@kromatv/app', () => ({ posterWidth: () => 120, RAIL_RESERVE: 40 }));

const { gridPosters, warmArt } = await import('./warm-art');

function source(kept: string[] = []) {
  const { client } = catalogueClient();
  const queryClient = new QueryClient();
  const films = Array.from({ length: 10 }, (_unused, at) => filmCard(`m${at}`, `Film ${at}`));
  queryClient.setQueryData(client.query.media.movieCards().queryKey, films);
  queryClient.setQueryData(client.query.media.showCards().queryKey, [seriesCard('s1', 'Dark')]);
  const vault = new ArtVault(
    fakeDisk(kept.map((url) => ({ url, file: url, bytes: 1, at: 0 }))).disk,
  );
  const keep = vi.spyOn(vault, 'keep').mockImplementation(() => undefined);
  return { client, queryClient, vault, keep };
}

function platform({ wifi }: { wifi: boolean }) {
  return {
    onWifi: () => Promise.resolve(wifi),
    prefetch: vi.fn((_urls: string[]) => Promise.resolve(true)),
    pageWidth: () => 390,
  };
}

describe('gridPosters', () => {
  it('names each poster of the films and series once per width the grids ask', () => {
    const urls = gridPosters(source(), 390);

    expect(urls).toHaveLength(new Set(urls).size);
    expect(urls.some((url) => url.includes('/m0'))).toBe(true);
    expect(urls.some((url) => url.includes('/s1'))).toBe(true);
  });

  it('names none before the films and series were read', () => {
    expect(gridPosters({ ...source(), queryClient: new QueryClient() }, 390)).toEqual([]);
  });
});

describe('warmArt', () => {
  it('fetches nothing away from Wi-Fi', async () => {
    const phone = platform({ wifi: false });

    await warmArt(source(), phone);

    expect(phone.prefetch).not.toHaveBeenCalled();
  });

  it('fetches the posters the vault lacks, eight at a time, and keeps each', async () => {
    const all = gridPosters(source(), 390);
    const warm = source(all.slice(0, 1));
    const phone = platform({ wifi: true });

    await warmArt(warm, phone);

    const fetched = phone.prefetch.mock.calls.flatMap(([urls]) => urls);
    expect(fetched).toEqual(all.slice(1));
    expect(phone.prefetch.mock.calls.every(([urls]) => urls.length <= 8)).toBe(true);
    expect(warm.keep).toHaveBeenCalledTimes(all.length - 1);
  });
});
