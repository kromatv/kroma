import type { MediaItem, ProgressEntry } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlaybackBackendProvider } from '#tv/features/playback/player/playback-backend';
import { fakeTvBackend } from '#tv/features/playback/player/tv-backend.fixture';
import { TvClientProvider } from '#tv/shared/navigation/router';
import { bilingual, movie } from '#tv/shared/playback/engine.fixture';
import { TitleAhead } from './title-ahead.component';

const languages = vi.hoisted(() => ({ audio: 'en' }));

vi.mock('#tv/shared/settings/lang-pref.hook', () => ({ useLangPrefs: () => languages }));

const FILM = bilingual(movie('film'));

const asked = vi.fn((_url: string, _how?: RequestInit) =>
  Promise.resolve(new Response(null, { status: 202 })),
);

const stay = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

interface Opened {
  item?: MediaItem;
  leftAt?: number;
  opensMaster?: boolean;
}

async function read({ item = FILM, leftAt = 0, opensMaster = true }: Opened = {}, ms = 1000) {
  const progress: ProgressEntry = {
    itemId: item.id,
    positionMs: leftAt,
    durationMs: item.durationMs,
    updatedAt: '2026-12-28T00:00:00Z',
    resumable: true,
  };
  const client = fakeClient({ playback: { itemProgress: async () => progress } });
  const { backend } = fakeTvBackend();
  backend.masterUrl = ({ startSec, rendition }) =>
    opensMaster ? `/film/${rendition}/${startSec}` : null;
  const page = render(
    <TvClientProvider client={client}>
      <PlaybackBackendProvider value={backend}>
        <TitleAhead item={item} />
      </PlaybackBackendProvider>
    </TvClientProvider>,
  );
  await stay(ms);
  return page;
}

beforeEach(() => {
  vi.useFakeTimers();
  asked.mockClear();
  vi.stubGlobal('fetch', asked);
  languages.audio = 'en';
});

describe('a title whose page is read', () => {
  it('is got ready once, as the player would open it', async () => {
    await read({}, 5000);

    expect(asked.mock.calls).toEqual([['/film/0/0', { method: 'POST' }]]);
  });

  it('is got ready where the viewer left it, in their language', async () => {
    languages.audio = 'fr';

    await read({ leftAt: 180_000 });

    expect(asked.mock.calls).toEqual([['/film/1/180', { method: 'POST' }]]);
  });

  it('is left alone by a viewer who only passes by', async () => {
    const page = await read({}, 200);

    page.unmount();
    await stay(5000);

    expect(asked).not.toHaveBeenCalled();
  });

  it('is left alone where the player opens its file', async () => {
    await read({ opensMaster: false }, 5000);

    expect(asked).not.toHaveBeenCalled();
  });

  it('says nothing when the server cannot be reached', async () => {
    asked.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await read();

    expect(asked).toHaveBeenCalledOnce();
  });
});
