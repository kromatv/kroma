import { type ContinueItem, ItemId, type MediaItem } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from '#mobile/lib/deferred.fixture';
import { defaultDub, movie } from '#mobile/lib/downloads/media-item.fixture';
import { catalogueClient } from '#mobile/lib/offline/catalogue.fixture';

const { client } = catalogueClient();

vi.mock('#mobile/lib/session', () => ({ useClient: () => client }));
vi.mock('#mobile/lib/lang-prefs.hook', () => ({ useLangPrefs: () => ({ audio: 'en' }) }));
vi.mock('../../../modules/video-decoders', () => ({ decodesAv1: () => false }));

const { ReadyMeanwhile } = await import('./ready-meanwhile.component');

const HEAT: MediaItem = {
  ...movie([defaultDub(0, 'en')]),
  id: ItemId.parse('i1'),
  container: 'avi',
  durationMs: 7_200_000,
};

const asked = vi.fn((_url: string) => Promise.resolve(new Response(null, { status: 202 })));
const askedFor = () => asked.mock.calls.map(([url]) => new URL(url).pathname);

const at = (positionMs: number) => ({
  positionMs,
  durationMs: 7_200_000,
  updatedAt: '2026-12-28T20:00:00Z',
});

const listed = (positionMs: number): ContinueItem => ({ ...at(positionMs), item: HEAT });

function holding({ read, list }: { read?: number; list?: number }) {
  const queries = new QueryClient();
  const { continueWatching, itemProgress } = client.query.playback;
  if (read !== undefined) {
    queries.setQueryData(itemProgress(HEAT.id).queryKey, { ...at(read), itemId: HEAT.id });
  }
  if (list !== undefined) {
    queries.setQueryData(continueWatching().queryKey, [listed(list)]);
  }
  return render(
    <QueryClientProvider client={queries}>
      <ReadyMeanwhile item={HEAT} />
    </QueryClientProvider>,
  );
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  asked.mockClear();
  vi.stubGlobal('fetch', asked);
});

describe('a title that opens while the server is asked where it was left', () => {
  it('is got ready where Home says it was left', async () => {
    holding({ list: 600_000 });

    await wait(100);

    expect(askedFor()).toEqual(['/api/items/i1/hls/copy/600/0/index.m3u8']);
  });

  it('is got ready where its own read says it was left, which is the newer one', async () => {
    holding({ read: 900_000, list: 600_000 });

    await wait(100);

    expect(askedFor()).toEqual(['/api/items/i1/hls/copy/900/0/index.m3u8']);
  });

  it('waits for the sign-in under way, which it is asked for with', async () => {
    const answer = deferred<{ token: string; user: null }>();
    void client.session.sharedTokenExchange('kept', () => answer.promise);
    holding({ list: 600_000 });
    await wait(100);
    const before = askedFor();

    answer.resolve({ token: 'fresh', user: null });
    await wait(0);

    expect(before).toEqual([]);
    expect(askedFor()).toEqual(['/api/items/i1/hls/copy/600/0/index.m3u8']);
  });

  it('is not asked for when the phone knows no position', async () => {
    holding({});

    await wait(100);

    expect(askedFor()).toEqual([]);
  });

  it('is not asked for when the player opens in the meantime', async () => {
    const page = holding({ list: 600_000 });

    page.unmount();
    await wait(100);

    expect(askedFor()).toEqual([]);
  });
});
