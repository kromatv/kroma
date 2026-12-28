import { ItemId, type MediaItem } from '@kromatv/client/media';
import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultDub, dub, movie } from '#mobile/lib/downloads/media-item.fixture';
import { openPage, phone, resetPhone } from '#mobile/screens/title-screen.fixture';

const languages = vi.hoisted(() => ({ audio: 'en' }));

vi.mock(
  'expo-router',
  async () => (await import('#mobile/screens/title-screen.fixture')).routerStub,
);
vi.mock(
  '#mobile/lib/session',
  async () => (await import('#mobile/screens/title-screen.fixture')).sessionStub,
);
vi.mock(
  '#mobile/lib/downloads',
  async () => (await import('#mobile/screens/title-screen.fixture')).downloadsStub,
);
vi.mock(
  '#mobile/lib/play.hook',
  async () => (await import('#mobile/screens/title-screen.fixture')).playStub,
);
vi.mock('#mobile/lib/lang-prefs.hook', () => ({ useLangPrefs: () => languages }));
vi.mock('../../../modules/video-decoders', () => ({ decodesAv1: () => false }));

const { ReadyToPlay } = await import('./ready-to-play.component');

const HEAT = ItemId.parse('i1');
const TWO_HOURS = 7_200_000;

const heat = (over: Partial<MediaItem> = {}): MediaItem => ({
  ...movie([defaultDub(0, 'en'), dub(1, 'fr')]),
  container: 'avi',
  durationMs: TWO_HOURS,
  ...over,
});

const leftAt = (positionMs: number) => ({
  itemId: 'i1',
  positionMs,
  durationMs: TWO_HOURS,
  updatedAt: '2026-12-28',
  resumable: true,
});

const asked = vi.fn((_url: string, _how?: RequestInit) =>
  Promise.resolve(new Response(null, { status: 202 })),
);

const stay = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

async function read(ms = 1000) {
  const page = openPage(<ReadyToPlay id={HEAT} />);
  await stay(ms);
  return page;
}

const askedFor = () => asked.mock.calls.map(([url]) => new URL(url).pathname);

beforeEach(() => {
  vi.useFakeTimers();
  resetPhone();
  asked.mockClear();
  vi.stubGlobal('fetch', asked);
  languages.audio = 'en';
  phone.answers['/items/i1'] = heat();
  phone.answers['/progress/i1'] = null;
});

describe('a film whose page is read', () => {
  it('is got ready once, from its beginning', async () => {
    await read(5000);

    expect(askedFor()).toEqual(['/api/items/i1/hls/copy/0/0/index.m3u8']);
    expect(asked.mock.calls[0]?.[1]).toEqual({ method: 'POST' });
  });

  it('is got ready where the viewer left it, in their language', async () => {
    languages.audio = 'fr';
    phone.answers['/progress/i1'] = leftAt(1_800_000);

    await read();

    expect(askedFor()).toEqual(['/api/items/i1/hls/copy/1800/1/index.m3u8']);
  });

  it('is got ready in its first language when it has none of theirs', async () => {
    languages.audio = 'de';

    await read();

    expect(askedFor()).toEqual(['/api/items/i1/hls/copy/0/0/index.m3u8']);
  });

  it('waits until it is known where the viewer left it', async () => {
    phone.answers['/progress/i1'] = new Promise((resolve) => {
      setTimeout(resolve, 3000, leftAt(600_000));
    });

    await read(2500);
    const before = askedFor();
    await stay(2500);

    expect(before).toEqual([]);
    expect(askedFor()).toEqual(['/api/items/i1/hls/copy/600/0/index.m3u8']);
  });

  it('is left alone by someone who only passes by', async () => {
    const page = await read(200);

    page.unmount();
    await stay(5000);

    expect(askedFor()).toEqual([]);
  });

  it('says nothing when the server cannot be reached', async () => {
    asked.mockRejectedValueOnce(new TypeError('Network request failed'));

    await read();

    expect(askedFor()).toHaveLength(1);
  });
});

describe('a film nobody has to get ready', () => {
  it('plays from its own file', async () => {
    phone.answers['/items/i1'] = heat({ container: 'mp4' });

    await read(5000);

    expect(askedFor()).toEqual([]);
  });

  it('is on the phone already', async () => {
    phone.held.add('i1');

    await read(5000);

    expect(askedFor()).toEqual([]);
  });

  it('plays on a television', async () => {
    phone.cast.device = { name: 'Living room' };

    await read(5000);

    expect(askedFor()).toEqual([]);
  });

  it('has its page under another screen', async () => {
    phone.isFocused = false;

    await read(5000);

    expect(askedFor()).toEqual([]);
  });
});

it('gets a file ready whose other language the phone cannot pick itself', async () => {
  languages.audio = 'fr';
  phone.answers['/items/i1'] = heat({ container: 'mp4' });

  await read();

  expect(askedFor()).toEqual(['/api/items/i1/hls/copy/0/1/index.m3u8']);
});
