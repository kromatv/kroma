import type { Query, RequestContext } from '../../core/client';
import { JobStarted } from '../jobs';
import { artworkApi } from './artwork';
import type { ItemId, LibraryId, ShowId } from './ids';
import { chosenArtApi } from './chosen-art';
import { clock, homeCardsQuery, type HomeOptions, homeQuery } from './home-query';
import {
  type DownloadChoice,
  type DownloadLane,
  downloadQuery,
  preparedDownloadApi,
} from './prepared-download';
import { rematchApi } from './rematch';
import { titleEditsApi } from './title-edits';
import {
  Health,
  Library,
  MediaCard,
  MediaItem,
  Show,
  ShowCard,
  ShowDetail,
  SplashEntry,
} from './schemas';
import { PersonDetailResponse, PersonResponse, SearchResponse } from './search';
import { CardSection, Section, SectionItem } from './sections';
import { type Chapter, ChapterList, type HlsAudioFilter, StoryboardManifest } from './tracks';

/** What this device can decode, for the HLS master builder.
 *
 * `copyCodecs` names the audio and `videoCodecs` the video, letting the server
 * override a stream copy it would play silent or black; omitted means no
 * declaration, an empty array means none. `copyCodecs` is not sent with
 * an `aac` request, `videoCodecs` is with every one. `sixSpeakers` says that this
 * device plays AAC on the six speakers of a home cinema or more, for a sound that is
 * made again to keep its channels; a server that cannot makes it stereo. `maxFrame` is the largest picture this
 * decoder accepts: a bigger source is fitted inside the nearest rung under it.
 * Both axes, because a scope frame breaks the width limit while clearing the
 * height one.
 *
 * `videoCodecs` carries ffprobe's codec names plus `h26410bit`, which is not a
 * codec: it says the decoder takes H.264 above 8 bits, since `h264` on its own
 * is read as the 8-bit 4:2:0 profile. */
export interface HlsMasterDeclaration {
  filter?: HlsAudioFilter;
  /** Asks for more sound than the film has. A server that cannot make it louder
   * plays it as it is. */
  louder?: boolean;
  subtitle?: string;
  copyCodecs?: string[];
  videoCodecs?: string[];
  sixSpeakers?: boolean;
  maxFrame?: { width: number; height: number };
  /** Asks before anyone pressed Play, which the server may refuse. */
  ahead?: boolean;
  /** Asks for the Google Cast TV that will play it, a player of its own beside
   * the one on this device. */
  cast?: boolean;
}

const frame = (maxFrame?: { width: number; height: number }) =>
  maxFrame && maxFrame.width > 0 && maxFrame.height > 0
    ? { maxw: Math.round(maxFrame.width), maxh: Math.round(maxFrame.height) }
    : {};

/** The page sections are laid across. */
export type BandPage = 'movies' | 'shows';

/** What the sections of a browse page are picked for: the order the page is
 * in, and the caller's day since the epoch. */
export interface BandAsk {
  sort?: 'added' | 'release' | 'title' | 'rating';
  day?: number;
}

/** The `?copy=&video=&maxw=&maxh=` a stream request carries: what this device can
 * decode, and the largest picture it accepts. An EMPTY codec list is itself a
 * declaration ("decode none"), which is why it is not the same as no list. */
export function streamQuery({ copyCodecs, videoCodecs, maxFrame }: HlsMasterDeclaration): Query {
  return { copy: copyCodecs, video: videoCodecs, ...frame(maxFrame) };
}

// Not a codec either: six channels of AAC on as many speakers.
const AAC_ON_SIX = 'aac6';

function forMode(mode: string, declaration: HlsMasterDeclaration): HlsMasterDeclaration {
  const { copyCodecs, sixSpeakers } = declaration;
  const copied = mode === 'aac' ? undefined : copyCodecs;
  if (!sixSpeakers || (mode !== 'aac' && !copied)) {
    return { ...declaration, copyCodecs: copied };
  }
  return { ...declaration, copyCodecs: [...(copied ?? []), AAC_ON_SIX] };
}

const flags = ({ louder, ahead, cast }: HlsMasterDeclaration): Query => ({
  louder: louder ? 1 : undefined,
  ahead: ahead ? 1 : undefined,
  cast: cast ? 1 : undefined,
});

/** How a device wants a title's clip. */
export interface PreviewChoice {
  /** Whether it draws AV1, the lighter of the two pictures. */
  av1?: boolean;
  /** The language to hear, as an account keeps it. The title's default one
   * where it does not speak it. */
  audio?: string | null;
  /** Whether a title without a clip answers with nothing, not with a 404: a browser
   * writes every 404 in its console. */
  quiet?: boolean;
}

const chosen = ({ av1, audio, quiet }: PreviewChoice): Query => ({
  av1: av1 || undefined,
  audio: audio || undefined,
  quiet: quiet || undefined,
});

const ticket = (ctx: RequestContext): Query => ({ t: ctx.mediaTicket() });

const sessionUrl =
  (ctx: RequestContext, leaf: 'index.m3u8' | 'parts/first') =>
  (
    id: ItemId,
    aac = false,
    startSec = 0,
    audio = 0,
    declaration: HlsMasterDeclaration = {},
  ): string => {
    const clean = aac ? 'aac' : 'copy';
    const mode = declaration.filter ? `aac-${declaration.filter}` : clean;
    return ctx.url(`/items/:id/hls/:mode/:anchor/:audio/${leaf}`, {
      params: {
        id,
        mode,
        anchor: Math.max(0, Math.round(startSec)),
        audio: Math.max(0, Math.round(audio)),
      },
      query: {
        ...streamQuery(forMode(mode, declaration)),
        ...ticket(ctx),
        subtitle: declaration.subtitle,
        ...flags(declaration),
      },
    });
  };

/** The catalogue: what the library holds, and the URLs that play it. */
export default function mediaApi(ctx: RequestContext) {
  const artwork = artworkApi(ctx);

  return {
    artwork,
    rematch: rematchApi(ctx),
    download: preparedDownloadApi(ctx),
    chosenArt: chosenArtApi(ctx),
    titleEdits: titleEditsApi(ctx),

    /** Takes a `signal`, so a heartbeat can bound it. */
    health: (opts?: { signal?: AbortSignal }) => ctx.get('/health', Health, opts),

    /** Public: a small random sample. */
    splash: async (): Promise<SplashEntry[]> => {
      const entries = await ctx.get('/splash', SplashEntry.array(), { concurrency: 'share' });
      return entries.map((e) => ({
        ...e,
        backdropUrl: artwork.resolve(e.backdropUrl) ?? e.backdropUrl,
      }));
    },

    libraries: () => ctx.get('/libraries', Library.array(), { concurrency: 'share' }),

    items: (library?: LibraryId) =>
      ctx.get('/items', MediaItem.array(), { query: { library }, concurrency: 'share' }),

    movies: (library?: LibraryId) =>
      ctx.get('/movies', MediaItem.array(), {
        query: { library },
        concurrency: 'share',
        hold: true,
      }),

    /** A fraction of `movies()`, for grids. */
    movieCards: (library?: LibraryId) =>
      ctx.get('/movies', MediaCard.array(), {
        query: { library, view: 'card' },
        concurrency: 'share',
        hold: true,
      }),

    shows: (library?: LibraryId) =>
      ctx.get('/shows', Show.array(), { query: { library }, concurrency: 'share', hold: true }),

    /** `shows()` without the cast and crew. */
    showCards: (library?: LibraryId) =>
      ctx.get('/shows', ShowCard.array(), {
        query: { library, view: 'card' },
        concurrency: 'share',
        hold: true,
      }),

    show: (id: ShowId) =>
      ctx.get('/shows/:id', ShowDetail, { params: { id }, concurrency: 'share' }),

    item: (id: ItemId) =>
      ctx.get('/items/:id', MediaItem, { params: { id }, concurrency: 'share' }),

    similar: (id: ItemId) => ctx.get('/items/:id/similar', MediaItem.array(), { params: { id } }),

    /** A fraction of `similar()`, for rails. */
    similarCards: (id: ItemId) =>
      ctx.get('/items/:id/similar', MediaCard.array(), { params: { id }, query: { view: 'card' } }),

    /** Public. Titles that match a free phrase, such as "christmas movie". */
    themed: (query: string) => ctx.get('/themed', MediaItem.array(), { query: { q: query } }),

    /** An ordered list of rails, translated and without duplicates. */
    home: (opts?: HomeOptions) =>
      ctx.get('/home', Section.array(), {
        query: homeQuery(opts),
        concurrency: 'share',
        hold: true,
      }),

    /** A fraction of `home()`: only what a poster draws. `first` is given its top section while
     * the rest is still being read, the first time. */
    homeCards: (opts?: HomeOptions & { first?: (section: CardSection) => void }) =>
      ctx.get('/home', CardSection.array(), {
        query: homeCardsQuery(opts),
        concurrency: 'share',
        hold: true,
        first: opts?.first,
      }),

    /** `ask.day` is the caller's day since the epoch, so the picks turn at their midnight. */
    bandCards: (browse: BandPage, ask?: BandAsk) =>
      ctx.get('/home/bands', CardSection.array(), {
        query: { browse, view: 'card', ...ask, ...clock() },
      }),

    /** One title a day. `null` only when the catalogue is empty. */
    featured: () => ctx.get('/home/featured', SectionItem.nullable()),

    /** Made on the first call, which answers `null`: the caller polls. `items` may be empty. */
    aiSuggest: (id: ItemId) =>
      ctx.get('/items/:id/ai-suggest', Section.nullable(), { params: { id } }),

    /** Forgives typos and voice transcripts. The server caps `limit` at 60. */
    search: (query: string, opts?: { library?: LibraryId; limit?: number }) =>
      ctx.get('/search', SearchResponse, {
        query: { q: query, view: 'card', ...opts },
        concurrency: 'latest',
      }),

    /** Best-known work first. `name` is a display name or the slug of a person's URL. */
    people: (name: string, opts?: { library?: LibraryId }) =>
      ctx.get('/people', PersonResponse, {
        query: { name, view: 'card', ...opts },
        concurrency: 'latest',
      }),

    person: (name: string) => ctx.get('/people/details', PersonDetailResponse, { query: { name } }),

    scan: () => ctx.post('/scan', JobStarted),

    /** The last `tail` lines, as plain text. */
    logs: (tail = 200) => ctx.text('/logs', { query: { tail } }),

    logsUrl: (tail = 200) => ctx.url('/logs', { query: { tail } }),

    /** Serves ranges. Carries the media ticket, as the element cannot send a header. */
    streamUrl: (id: ItemId) => ctx.url('/items/:id/stream', { params: { id }, query: ticket(ctx) }),

    /** An omitted list of codecs has no preference; an empty one decodes none, so everything is
     * transcoded. Mixing them up would leave a device with tracks it cannot play offline. */
    downloadUrl: (id: ItemId, choice: DownloadChoice = {}) =>
      ctx.url('/items/:id/download', { params: { id }, query: downloadQuery(choice) }),

    /** What one of several connections carries of the file at `downloadUrl`, for an account
     * with `parallelDownloads` on. It resumes by itself, even while the file is made. */
    downloadLaneUrl: (id: ItemId, choice: DownloadChoice, lane: DownloadLane) =>
      ctx.url('/items/:id/download/lane', {
        params: { id },
        query: { ...downloadQuery(choice), ...lane },
      }),

    /** `aac` transcodes the track to stereo AAC, for a player that cannot decode it. */
    hlsMasterUrl: sessionUrl(ctx, 'index.m3u8'),

    /** The first seconds of the same remux in one answer, for `readBeginning`. */
    hlsBeginningUrl: sessionUrl(ctx, 'parts/first'),

    /** Text subtitles only, extracted when asked. */
    subtitleUrl: (id: ItemId, index: number) =>
      ctx.url('/items/:id/subtitles/:index.vtt', { params: { id, index }, query: ticket(ctx) }),

    /** The subtitles of a disc, which are pictures: one answer holds `seconds` of
     * the film, and `{nth}` stands for which of them. */
    subtitlePicturesUrl: (id: ItemId, index: number, seconds: number) =>
      ctx.url('/items/:id/subtitles/:index/pictures/:seconds/{nth}', {
        params: { id, index, seconds },
        query: ticket(ctx),
      }),

    /** Empty when the file has none. */
    chapters: async (id: ItemId): Promise<Chapter[]> => {
      const list = await ctx.get('/items/:id/chapters', ChapterList, { params: { id } });
      return list.chapters;
    },

    /** The short clip of a title, with its sound. The server answers 404 while
     * there is none. */
    previewUrl: (id: ItemId, choice: PreviewChoice = {}) =>
      ctx.url('/items/:id/preview', {
        params: { id },
        query: { ...chosen(choice), ...ticket(ctx) },
      }),

    /** `previewUrl` for a show, which plays the clip of its opening episode. */
    showPreviewUrl: (id: ShowId, choice: PreviewChoice = {}) =>
      ctx.url('/shows/:id/preview', {
        params: { id },
        query: { ...chosen(choice), ...ticket(ctx) },
      }),

    /** The HLS playlist of a clip read from the title's film as it plays, for one
     * whose own is not made yet. The server answers 404 where it makes none. */
    livePreviewUrl: (id: ItemId, choice: PreviewChoice = {}) =>
      ctx.url('/items/:id/preview/live.m3u8', {
        params: { id },
        query: { ...chosen(choice), ...ticket(ctx) },
      }),

    /** `livePreviewUrl` for a show, which plays the one of its opening episode. */
    showLivePreviewUrl: (id: ShowId, choice: PreviewChoice = {}) =>
      ctx.url('/shows/:id/preview/live.m3u8', {
        params: { id },
        query: { ...chosen(choice), ...ticket(ctx) },
      }),

    storyboardUrl: (id: ItemId) =>
      ctx.url('/items/:id/storyboard', { params: { id }, query: ticket(ctx) }),

    /** `'pending'` while the server makes it, `null` when the title has no usable file. */
    storyboard: async (id: ItemId): Promise<StoryboardManifest | 'pending' | null> => {
      const res = await ctx.send('/items/:id/storyboard', { params: { id } });
      if (res.status === 202) {
        return 'pending';
      }
      if (!res.ok) {
        return null;
      }
      return StoryboardManifest.parse(await res.json());
    },
  };
}

declare module '../../core/client' {
  interface Domains {
    media: ReturnType<typeof mediaApi>;
  }
}
