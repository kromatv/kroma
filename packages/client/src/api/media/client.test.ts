import { describe, expect, it, vi } from 'vitest';
import { checkEndpoint, type Endpoint } from '../../endpoints.fixture';
import { createKromaClient, type KromaClient } from '../../kroma-client';
import { recordingClient, recordRequest, ticketedClient } from '../../kroma-client.fixture';
import { ItemId, LibraryId, SeasonId, ShowId } from './ids';

const item = ItemId.parse('i1');
const spaced = ItemId.parse('i 1');
const show = ShowId.parse('s1');
const library = LibraryId.parse('lib1');

const HERE = `utcOffset=${0 - new Date().getTimezoneOffset()}`;

const HEAT_EDIT = {
  title: 'Heat',
  originalTitle: null,
  sortTitle: null,
  tagline: null,
  overview: null,
  year: null,
  released: '1995-12-15',
  genres: ['Crime'],
  directors: ['Michael Mann'],
  contentRating: 'FR-12',
  cast: [{ name: 'Al Pacino', role: 'Vincent Hanna' }],
  crew: [{ name: 'Art Linson', job: 'Producer' }],
  studios: ['Forward Pass'],
  countries: ['US'],
  originalLanguage: 'en',
  runtime: 170,
  tags: ['Christmas'],
};

describe('the media endpoints', () => {
  it.each<Endpoint>([
    { name: 'health', call: (c) => c.media.health(), method: 'GET', path: '/health' },
    { name: 'splash', call: (c) => c.media.splash(), method: 'GET', path: '/splash' },
    { name: 'libraries', call: (c) => c.media.libraries(), method: 'GET', path: '/libraries' },
    { name: 'items', call: (c) => c.media.items(), method: 'GET', path: '/items' },
    {
      name: 'items scoped to one library',
      call: (c) => c.media.items(library),
      method: 'GET',
      path: '/items?library=lib1',
    },
    {
      name: 'movies',
      call: (c) => c.media.movies(library),
      method: 'GET',
      path: '/movies?library=lib1',
    },
    {
      name: 'movieCards',
      call: (c) => c.media.movieCards(),
      method: 'GET',
      path: '/movies?view=card',
    },
    { name: 'shows', call: (c) => c.media.shows(), method: 'GET', path: '/shows' },
    {
      name: 'showCards',
      call: (c) => c.media.showCards(),
      method: 'GET',
      path: '/shows?view=card',
    },
    { name: 'show', call: (c) => c.media.show(show), method: 'GET', path: '/shows/s1' },
    { name: 'item', call: (c) => c.media.item(spaced), method: 'GET', path: '/items/i%201' },
    {
      name: 'chapters',
      call: (c) => c.media.chapters(spaced),
      method: 'GET',
      path: '/items/i%201/chapters',
    },
    {
      name: 'onScreen',
      call: (c) => c.media.onScreen(spaced),
      method: 'GET',
      path: '/items/i%201/on-screen',
    },
    {
      name: 'similar',
      call: (c) => c.media.similar(spaced),
      method: 'GET',
      path: '/items/i%201/similar',
    },
    {
      name: 'similarCards',
      call: (c) => c.media.similarCards(spaced),
      method: 'GET',
      path: '/items/i%201/similar?view=card',
    },
    {
      name: 'themed',
      call: (c) => c.media.themed('christmas & co'),
      method: 'GET',
      path: '/themed?q=christmas+%26+co',
    },
    { name: 'home', call: (c) => c.media.home(), method: 'GET', path: `/home?${HERE}` },
    {
      name: 'homeCards',
      call: (c) => c.media.homeCards(),
      method: 'GET',
      path: `/home?view=card&${HERE}`,
    },
    {
      name: 'homeCards naming its layouts',
      call: (c) => c.media.homeCards({ layouts: ['hero', 'ranked'] }),
      method: 'GET',
      path: `/home?view=card&layouts=hero%2Cranked&${HERE}`,
    },
    { name: 'featured', call: (c) => c.media.featured(), method: 'GET', path: '/home/featured' },
    {
      name: 'aiSuggest',
      call: (c) => c.media.aiSuggest(spaced),
      method: 'GET',
      path: '/items/i%201/ai-suggest',
    },
    {
      name: 'search',
      call: (c) => c.media.search('dune', { limit: 20 }),
      method: 'GET',
      path: '/search?q=dune&view=card&limit=20',
    },
    {
      name: 'people',
      call: (c) => c.media.people('Denis V', { library }),
      method: 'GET',
      path: '/people?name=Denis+V&view=card&library=lib1',
    },
    {
      name: 'person',
      call: (c) => c.media.person('Denis V'),
      method: 'GET',
      path: '/people/details?name=Denis+V',
    },
    { name: 'scan', call: (c) => c.media.scan(), method: 'POST', path: '/scan' },
    { name: 'logs', call: (c) => c.media.logs(), method: 'GET', path: '/logs?tail=200' },
    {
      name: 'rematch.candidates',
      call: (c) => c.media.rematch.candidates('movie', spaced),
      method: 'GET',
      path: '/rematch/movie/i%201/candidates',
    },
    {
      name: 'rematch.candidates with a typed query',
      call: (c) => c.media.rematch.candidates('show', show, ' the wire & co '),
      method: 'GET',
      path: '/rematch/show/s1/candidates?q=the+wire+%26+co',
    },
    {
      name: 'rematch.set',
      call: (c) => c.media.rematch.set('movie', spaced, 603),
      method: 'POST',
      path: '/rematch/movie/i%201',
      body: { tmdbId: 603 },
    },
    {
      name: 'download.prepare',
      call: (c) => c.media.download.prepare(spaced, { copy: ['aac'], video: [], audio: [0, 2] }),
      method: 'POST',
      path: '/items/i%201/download/prepare?copy=aac&video=&audio=0%2C2',
    },
    {
      name: 'download.prepare a smaller one',
      call: (c) => c.media.download.prepare(spaced, { audio: [1], size: 'small' }),
      method: 'POST',
      path: '/items/i%201/download/prepare?audio=1&size=small',
    },
    {
      name: 'download.prepare a smaller one in two formats',
      call: (c) => c.media.download.prepare(spaced, { size: 'small', mixed: true }),
      method: 'POST',
      path: '/items/i%201/download/prepare?size=small&mixed=true',
    },
    {
      name: 'download.discard',
      call: (c) => c.media.download.discard(spaced, { copy: ['aac'], audio: [0, 2] }),
      method: 'DELETE',
      path: '/items/i%201/download/prepare?copy=aac&audio=0%2C2',
    },
    {
      name: 'download.small',
      call: (c) => c.media.download.small(spaced, { audio: [1], video: ['hevc'] }),
      method: 'GET',
      path: '/items/i%201/download/small?video=hevc&audio=1',
    },
    {
      name: 'download.giveUpSmall',
      call: (c) => c.media.download.giveUpSmall(spaced),
      method: 'DELETE',
      path: '/items/i%201/download/small',
    },
    {
      name: 'chosenArt.get',
      call: (c) => c.media.chosenArt.get('show', show),
      method: 'GET',
      path: '/art/show/s1',
    },
    {
      name: 'chosenArt.choose',
      call: (c) =>
        c.media.chosenArt.choose(
          { kind: 'item', id: spaced, role: 'poster' },
          new Blob(['x'], { type: 'image/png' }),
        ),
      method: 'POST',
      path: '/art/item/i%201/poster',
    },
    {
      name: 'chosenArt.offers',
      call: (c) => c.media.chosenArt.offers('season', SeasonId.parse('s1:2')),
      method: 'GET',
      path: '/art/season/s1%3A2/offers',
    },
    {
      name: 'chosenArt.chooseLink',
      call: (c) =>
        c.media.chosenArt.chooseLink(
          { kind: 'season', id: SeasonId.parse('s1:2'), role: 'poster' },
          'https://art.test/heat.jpg',
        ),
      method: 'POST',
      path: '/art/season/s1%3A2/poster/link',
      body: { url: 'https://art.test/heat.jpg' },
    },
    {
      name: 'chosenArt.chooseOffered',
      call: (c) =>
        c.media.chosenArt.chooseOffered({ kind: 'show', id: show, role: 'logo' }, 'heat.png'),
      method: 'POST',
      path: '/art/show/s1/logo/offer',
      body: { file: 'heat.png' },
    },
    {
      name: 'chosenArt.reset',
      call: (c) => c.media.chosenArt.reset({ kind: 'item', id: spaced, role: 'backdrop' }),
      method: 'DELETE',
      path: '/art/item/i%201/backdrop',
    },
    {
      name: 'titleEdits.get',
      call: (c) => c.media.titleEdits.get('show', show),
      method: 'GET',
      path: '/edits/show/s1',
    },
    {
      name: 'titleEdits.get of a season',
      call: (c) => c.media.titleEdits.get('season', SeasonId.parse('s1:2')),
      method: 'GET',
      path: '/edits/season/s1%3A2',
    },
    {
      name: 'titleEdits.put',
      call: (c) => c.media.titleEdits.put('item', spaced, HEAT_EDIT),
      method: 'PUT',
      path: '/edits/item/i%201',
      body: HEAT_EDIT,
    },
  ])('$name', checkEndpoint);
});

describe('the clock of the caller', () => {
  it.each([
    ['ahead of', -780, 780],
    ['behind', 300, -300],
    ['on', 0, 0],
  ])('goes with a home and its sections, in minutes, when it is %s UTC', async (_, zone, sent) => {
    vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(zone);

    const home = await recordRequest((c) => c.media.homeCards());
    const bands = await recordRequest((c) =>
      c.media.bandCards('movies', { sort: 'added', day: 3 }),
    );

    expect(home.path).toBe(`/home?view=card&utcOffset=${sent}`);
    expect(bands.path).toBe(
      `/home/bands?browse=movies&view=card&sort=added&day=3&utcOffset=${sent}`,
    );
  });
});

describe('the URL builders, which make no request', () => {
  const { client } = recordingClient();

  it.each([
    ['streamUrl', client.media.streamUrl(spaced), '/items/i%201/stream'],
    ['subtitleUrl', client.media.subtitleUrl(spaced, 3), '/items/i%201/subtitles/3.vtt'],
    [
      'subtitlePicturesUrl',
      client.media.subtitlePicturesUrl(spaced, 3, 60),
      '/items/i%201/subtitles/3/pictures/60/{nth}',
    ],
    ['storyboardUrl', client.media.storyboardUrl(spaced), '/items/i%201/storyboard'],
    ['previewUrl', client.media.previewUrl(spaced), '/items/i%201/preview'],
    ['showPreviewUrl', client.media.showPreviewUrl(show), '/shows/s1/preview'],
    ['livePreviewUrl', client.media.livePreviewUrl(spaced), '/items/i%201/preview/live.m3u8'],
    ['showLivePreviewUrl', client.media.showLivePreviewUrl(show), '/shows/s1/preview/live.m3u8'],
    ['posterUrl', client.media.artwork.posterUrl(spaced), '/items/i%201/poster'],
    ['showPosterUrl', client.media.artwork.showPosterUrl(show), '/shows/s1/poster'],
    ['logsUrl', client.media.logsUrl(), '/logs?tail=200'],
    ['downloadUrl', client.media.downloadUrl(spaced), '/items/i%201/download'],
    [
      'downloadUrl keeps "copy nothing" distinct from "no preference"',
      client.media.downloadUrl(spaced, { copy: [], video: [] }),
      '/items/i%201/download?copy=&video=',
    ],
    [
      'downloadUrl with a codec set',
      client.media.downloadUrl(spaced, { copy: ['aac', 'ac3'] }),
      '/items/i%201/download?copy=aac%2Cac3',
    ],
    [
      'downloadUrl with the audio tracks to keep',
      client.media.downloadUrl(spaced, { audio: [1] }),
      '/items/i%201/download?audio=1',
    ],
    [
      'downloadLaneUrl',
      client.media.downloadLaneUrl(spaced, { audio: [1] }, { lane: 0, lanes: 4, stripe: 100 }),
      '/items/i%201/download/lane?audio=1&lane=0&lanes=4&stripe=100',
    ],
  ])('%s', (_name, url, path) => {
    expect(url).toBe(`http://kroma.test/api${path}`);
  });
});

describe('the URLs a player fetches for itself', () => {
  it('carries the account media ticket, because the element cannot send a header', async () => {
    const client = await ticketedClient();

    expect(client.media.streamUrl(item)).toBe(
      'http://kroma.test/api/items/i1/stream?t=dev.999.sig',
    );
    expect(client.media.subtitleUrl(item, 2)).toBe(
      'http://kroma.test/api/items/i1/subtitles/2.vtt?t=dev.999.sig',
    );
    expect(client.media.storyboardUrl(item)).toBe(
      'http://kroma.test/api/items/i1/storyboard?t=dev.999.sig',
    );
    expect(client.media.previewUrl(item, { av1: true, audio: 'fr-CA' })).toBe(
      'http://kroma.test/api/items/i1/preview?av1=true&audio=fr-CA&t=dev.999.sig',
    );
    expect(client.media.livePreviewUrl(item, { av1: true, audio: 'fr-CA', quiet: true })).toBe(
      'http://kroma.test/api/items/i1/preview/live.m3u8?av1=true&audio=fr-CA&quiet=true&t=dev.999.sig',
    );
    expect(client.media.hlsMasterUrl(item, false, 0, 0, { copyCodecs: ['aac'] })).toBe(
      'http://kroma.test/api/items/i1/hls/copy/0/0/index.m3u8?copy=aac&t=dev.999.sig',
    );
  });

  it('leaves the download alone: a plain fetch sends the bearer as a header', async () => {
    const client = await ticketedClient();

    expect(client.media.downloadUrl(item)).toBe('http://kroma.test/api/items/i1/download');
  });

  it('drops the ticket from every URL once the session is cleared', async () => {
    const client = await ticketedClient();
    client.setAuthToken(undefined);

    expect(client.media.streamUrl(item)).toBe('http://kroma.test/api/items/i1/stream');
  });
});

const SPLASH = {
  kind: 'movie',
  title: 'Dune',
  year: 2021,
  backdropUrl: '/api/images/b.webp',
};

describe('splash', () => {
  it('resolves each art path against the server, like every other poster', async () => {
    const { client } = recordingClient(() => ({ json: [SPLASH] }));

    const entries = await client.media.splash();

    expect(entries[0]?.backdropUrl).toBe('http://kroma.test/api/images/b.webp');
  });

  it('leaves an absolute URL alone and keeps the rest of the entry', async () => {
    const absolute = { ...SPLASH, backdropUrl: 'https://image.tmdb.org/b.jpg' };
    const { client } = recordingClient(() => ({ json: [absolute] }));

    const entries = await client.media.splash();

    expect(entries[0]).toEqual({ ...absolute, trending: false });
  });

  it('keeps an entry whose backdrop resolves to nothing as the server sent it', async () => {
    const { client } = recordingClient(() => ({ json: [{ ...SPLASH, backdropUrl: '' }] }));

    const entries = await client.media.splash();

    expect(entries[0]?.backdropUrl).toBe('');
  });

  it('answers an empty sample with an empty list', async () => {
    const { client } = recordingClient(() => ({ json: [] }));

    await expect(client.media.splash()).resolves.toEqual([]);
  });
});

describe('the HLS master URL', () => {
  const { client } = recordingClient();
  const url = (...args: Parameters<typeof client.media.hlsMasterUrl>) =>
    client.media.hlsMasterUrl(...args).replace('http://kroma.test/api', '');

  it('emits the copy program at anchor 0, audio 0', () => {
    expect(url(item)).toBe('/items/i1/hls/copy/0/0/index.m3u8');
  });

  it('emits the aac program for the AAC variant', () => {
    expect(url(item, true)).toBe('/items/i1/hls/aac/0/0/index.m3u8');
  });

  it('puts the anchor (rounded, clamped) and audio track in the path', () => {
    expect(url(item, false, 600.6, 2)).toBe('/items/i1/hls/copy/601/2/index.m3u8');
    expect(url(item, false, -5, -1)).toBe('/items/i1/hls/copy/0/0/index.m3u8');
  });

  it('asks for the beginning of the film under the same session', () => {
    const beginning = client.media.hlsBeginningUrl(item, true, 600, 2, { videoCodecs: ['h264'] });

    expect(beginning).toBe('http://kroma.test/api/items/i1/hls/aac/600/2/parts/first?video=h264');
  });

  it('says so when the beginning is asked for before anyone pressed Play', () => {
    expect(client.media.hlsBeginningUrl(item, false, 0, 0, { ahead: true })).toBe(
      'http://kroma.test/api/items/i1/hls/copy/0/0/parts/first?ahead=1',
    );
  });

  it('says so when the TV it casts to is what will play it', () => {
    expect(url(item, false, 0, 0, { cast: true })).toBe('/items/i1/hls/copy/0/0/index.m3u8?cast=1');
  });

  it('makes a loudness filter the mode segment, which forces the transcode path', () => {
    expect(url(item, false, 0, 0, { filter: 'night' })).toBe(
      '/items/i1/hls/aac-night/0/0/index.m3u8',
    );
  });

  it('names what the device decodes beside a filter, for the server to keep the channels', () => {
    expect(url(item, false, 0, 0, { filter: 'night', copyCodecs: ['ac3'] })).toBe(
      '/items/i1/hls/aac-night/0/0/index.m3u8?copy=ac3',
    );
  });

  it('asks for a louder film beside what is played, which a server without it plays as it is', () => {
    expect(url(item, false, 0, 0, { louder: true, copyCodecs: ['ac3'] })).toBe(
      '/items/i1/hls/copy/0/0/index.m3u8?copy=ac3&louder=1',
    );
  });

  it('declares decodable codecs so the server can override an unplayable copy', () => {
    expect(url(item, false, 0, 0, { copyCodecs: ['aac', 'eac3'] })).toBe(
      '/items/i1/hls/copy/0/0/index.m3u8?copy=aac%2Ceac3',
    );
  });

  it('ignores declared audio codecs once the request already transcodes', () => {
    expect(url(item, true, 0, 0, { copyCodecs: ['aac'] })).toBe('/items/i1/hls/aac/0/0/index.m3u8');
  });

  it('declares decodable video, which the audio treatment never suppresses', () => {
    expect(url(item, true, 0, 0, { videoCodecs: ['h264'] })).toBe(
      '/items/i1/hls/aac/0/0/index.m3u8?video=h264',
    );
  });

  it('declares both axes of the decoder ceiling, which the server fits inside', () => {
    expect(url(item, false, 0, 0, { maxFrame: { width: 1920, height: 1080 } })).toBe(
      '/items/i1/hls/copy/0/0/index.m3u8?maxw=1920&maxh=1080',
    );
  });

  it('declares no ceiling for a device that never probed one', () => {
    expect(url(item, false, 0, 0, { maxFrame: { width: 0, height: 0 } })).toBe(
      '/items/i1/hls/copy/0/0/index.m3u8',
    );
  });
});

describe('logs', () => {
  it('returns the log body on success', async () => {
    const { client } = recordingClient(() => ({ text: 'line one\nline two' }));

    await expect(client.media.logs()).resolves.toBe('line one\nline two');
  });

  it('throws on a non-ok response', async () => {
    const { client } = recordingClient(() => ({ ok: false, status: 503 }));

    await expect(client.media.logs()).rejects.toMatchObject({ status: 503 });
  });
});

describe('storyboard', () => {
  const manifest = {
    url: '/api/sb.jpg',
    interval: 10,
    tileW: 160,
    tileH: 90,
    cols: 5,
    rows: 5,
    count: 25,
    duration: 250,
  };

  it('maps 202 to pending, a non-ok to null, and 200 to the manifest', async () => {
    const pending = recordingClient(() => ({ status: 202 })).client;
    const missing = recordingClient(() => ({ ok: false, status: 404 })).client;
    const ready = recordingClient(() => ({ json: manifest })).client;

    await expect(pending.media.storyboard(item)).resolves.toBe('pending');
    await expect(missing.media.storyboard(item)).resolves.toBeNull();
    await expect(ready.media.storyboard(item)).resolves.toEqual(manifest);
  });
});

describe('chapters', () => {
  it('answers the list the server sends, a chapter with no name included', async () => {
    const chapters = [
      { startMs: 0, endMs: 96_000, title: 'Opening' },
      { startMs: 96_000, endMs: 2_760_000 },
    ];
    const { client } = recordingClient(() => ({ json: { chapters } }));

    await expect(client.media.chapters(item)).resolves.toEqual(chapters);
  });
});

describe('onScreen', () => {
  it('answers the songs the server sends, one with no artist included', async () => {
    const songs = [
      { title: 'Mean to Me', artist: 'Annette Hanshaw', startMs: 61_000, endMs: 92_000 },
      { title: 'Main Title', startMs: 95_000, endMs: 120_000 },
    ];
    const { client } = recordingClient(() => ({ json: { songs } }));

    await expect(client.media.onScreen(item)).resolves.toEqual({ songs });
  });

  it('answers the cast with when each one is seen, someone with no photo included', async () => {
    const cast = [
      {
        name: 'Cary Grant',
        tmdbId: 2638,
        character: 'Peter Joshua',
        profileUrl: '/p/1.jpg',
        seen: [{ startMs: 6_000, endMs: 48_000 }],
      },
      { name: 'Extra', seen: [] },
    ];
    const { client } = recordingClient(() => ({ json: { cast } }));

    await expect(client.media.onScreen(item)).resolves.toEqual({ cast });
  });
});

describe('the long lists', () => {
  it.each<[string, (client: KromaClient) => Promise<unknown>]>([
    ['movies', ({ media }) => media.movies()],
    ['movieCards', ({ media }) => media.movieCards()],
    ['shows', ({ media }) => media.shows()],
    ['showCards', ({ media }) => media.showCards()],
    ['home', ({ media }) => media.home()],
    ['homeCards', ({ media }) => media.homeCards()],
  ])('%s is the same array while the server has nothing newer', async (_, read) => {
    const client = createKromaClient({
      baseUrl: 'http://kroma.test',
      fetch: async (_input, init) =>
        new Headers(init?.headers).get('If-None-Match') === '"a"'
          ? new Response(null, { status: 304 })
          : new Response('[]', { headers: { ETag: '"a"' } }),
    });

    const first = await read(client);

    await expect(read(client)).resolves.toBe(first);
  });
});
