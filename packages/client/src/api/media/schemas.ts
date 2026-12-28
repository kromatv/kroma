import { z } from 'zod';
import { CastMember, Metadata } from './credits';
import { ItemId, LibraryId, MediaFileId, ShowId } from './ids';
import { Prose } from './prose';
import { AudioAnalysis, Edition, Marker, MediaFile, Tracks, VideoTrack } from './tracks';

export const MediaKind = z.enum(['movie', 'episode', 'video']);
export type MediaKind = z.infer<typeof MediaKind>;

export const LibraryKind = z.enum(['movies', 'shows', 'mixed']);
export type LibraryKind = z.infer<typeof LibraryKind>;

/** One TMDB title offered by the "fix the match" picker. `score` is the
 * matcher's 0..1 confidence against what the filename parsed to. */
export const MatchCandidate = z.object({
  tmdbId: z.number(),
  title: z.string(),
  originalTitle: z.string().nullish(),
  year: z.number().nullish(),
  posterUrl: z.string().nullish(),
  overview: Prose.nullish(),
  rating: z.number().nullish(),
  score: z.number(),
  current: z.boolean(),
});
export type MatchCandidate = z.infer<typeof MatchCandidate>;

/** What a person who manages the library writes by hand about: a film or an
 * episode (`item`), a show, or a show's season, which keeps only its name and
 * its summary. */
export const TitleKind = z.enum(['item', 'show', 'season']);
export type TitleKind = z.infer<typeof TitleKind>;

/** Whose chosen art: a film or an episode (`item`), a show, or a show's season,
 * which takes only a poster. */
export const ArtKind = z.enum(['item', 'show', 'season']);
export type ArtKind = z.infer<typeof ArtKind>;

/** Which of a title's pictures an admin chooses: `still` is an episode's thumbnail. */
export const ArtRole = z.enum(['poster', 'backdrop', 'logo', 'still']);
export type ArtRole = z.infer<typeof ArtRole>;

const ArtUrls = z.object({
  poster: z.string().nullable(),
  backdrop: z.string().nullable(),
  logo: z.string().nullish(),
  still: z.string().nullish(),
});

/** `GET /api/art/{kind}/{id}`: the URL of each picture an admin chose, and in
 * `shown` the URL of the one the title shows, whoever chose it. An older server
 * leaves `shown` out. */
export const ChosenArt = ArtUrls.extend({ shown: ArtUrls.nullish() });
export type ChosenArt = z.infer<typeof ChosenArt>;

/** One picture TMDB has for a title: the name it is chosen by, a small copy of
 * it, the language of the words drawn on it (`fr`), null when it has none, its
 * size in pixels, and whether the title shows it now. */
export const ArtOffer = z.object({
  file: z.string(),
  previewUrl: z.string(),
  language: z.string().nullable(),
  width: z.number(),
  height: z.number(),
  current: z.boolean(),
});
export type ArtOffer = z.infer<typeof ArtOffer>;

/** `GET /api/art/{kind}/{id}/offers`: the pictures TMDB has for each of a
 * title's pictures, the reader's language first. */
export const ArtOffers = z.object({
  poster: z.array(ArtOffer),
  backdrop: z.array(ArtOffer),
  logo: z.array(ArtOffer),
  still: z.array(ArtOffer),
});
export type ArtOffers = z.infer<typeof ArtOffers>;

/** `POST /api/art/{kind}/{id}/{role}`: where the chosen picture is served. */
export const ArtShown = z.object({ url: z.string() });
export type ArtShown = z.infer<typeof ArtShown>;

/** One person in a title's cast as it is written: their name and the part
 * they play. */
export const Actor = z.object({
  name: z.string(),
  role: z.string().nullable().default(null),
});
export type Actor = z.infer<typeof Actor>;

/** `GET` and `PUT /api/edits/{kind}/{id}`: what was written by hand about a
 * film or a show. Each field comes before the provider's in every language,
 * and a null one follows the provider. */
export const TitleEdit = z.object({
  title: z.string().nullable(),
  originalTitle: z.string().nullable().default(null),
  sortTitle: z.string().nullable().default(null),
  tagline: z.string().nullable().default(null),
  overview: z.string().nullable(),
  year: z.number().int().nullable(),
  released: z.string().nullable().default(null),
  genres: z.array(z.string()).nullable(),
  directors: z.array(z.string()).nullable().default(null),
  contentRating: z.string().nullable().default(null),
  cast: z.array(Actor).nullable().default(null),
  studios: z.array(z.string()).nullable().default(null),
  countries: z.array(z.string()).nullable().default(null),
  originalLanguage: z.string().nullable().default(null),
  runtime: z.number().int().nullable().default(null),
  tags: z.array(z.string()).nullable().default(null),
});
export type TitleEdit = z.infer<typeof TitleEdit>;

/** What a {@link TitleEdit} can hold, as the server checks it: characters in a
 * name, a tagline, a summary, one genre, one person's name and one part, one
 * studio, one country, one tag, how many genres, directors, actors, studios,
 * countries and tags, the years and the minutes of a runtime. An age rating is
 * held to the labels the server knows, and `contentRating` only bounds what a
 * field takes. */
export const TITLE_EDIT_LIMITS = {
  title: 300,
  tagline: 300,
  overview: 10_000,
  genre: 60,
  genres: 20,
  person: 100,
  directors: 20,
  cast: 50,
  role: 100,
  studio: 100,
  studios: 10,
  country: 60,
  countries: 20,
  tag: 60,
  tags: 50,
  contentRating: 40,
  years: [1800, 2200],
  runtime: [1, 1440],
} as const;

/** Route vocabulary for a rematch: the catalog's split, not TMDB's `tv`. */
export const RematchKind = z.enum(['movie', 'show']);
export type RematchKind = z.infer<typeof RematchKind>;

/** `GET /api/rematch/{kind}/{id}/candidates`. `pinned` means an operator chose
 * the current match, so there is a pin to reset. */
export const MatchCandidates = z.object({
  query: z.string(),
  year: z.number().nullish(),
  currentTmdbId: z.number().nullish(),
  pinned: z.boolean(),
  results: z.array(MatchCandidate),
});
export type MatchCandidates = z.infer<typeof MatchCandidates>;

const CatalogEntry = z.object({
  title: z.string(),
  year: z.number().nullable(),
  library: LibraryId,
  video: VideoTrack.nullable(),
  addedAt: z.string(),
  metadata: Metadata.nullish(),
});

/** `files` arrives ranked best-first, so `files[0]` is the preferred file of the
 * preferred edition and `defaultFileId` names it. `editions` lists the cuts those
 * files realise, the preferred one first; every file names exactly one of them in
 * `editionId`. */
export const MediaItem = CatalogEntry.extend(Tracks.shape).extend({
  id: ItemId,
  kind: MediaKind,
  showId: ShowId.nullable(),
  showTitle: z.string().nullable(),
  season: z.number().nullable(),
  episode: z.number().nullable(),
  episodeEnd: z.number().nullable(),
  episodeTitle: z.string().nullable(),
  files: z.array(MediaFile),
  editions: z.array(Edition).default([]),
  defaultFileId: MediaFileId.nullish(),
  markers: z.array(Marker).nullish(),
  audioAnalysis: AudioAnalysis.nullish(),
});
export type MediaItem = z.infer<typeof MediaItem>;

/** In the spelling a file wrote (`fre`, `en`): fold them with `langBase`. */
const TrackLanguages = z.object({
  audioLanguages: z.array(z.string()).optional(),
  subtitleLanguages: z.array(z.string()).optional(),
});

/** A movie as a list draws it (`GET /api/movies?view=card`): what a grid sorts,
 * filters and paints, without the files, tracks, cast and crew only its own page
 * reads. Every `MediaItem` is one. `showId` is present only on an episode. */
export const MediaCard = MediaItem.pick({
  id: true,
  title: true,
  kind: true,
  year: true,
  durationMs: true,
  video: true,
  library: true,
  addedAt: true,
  metadata: true,
})
  .extend({ showId: ShowId.nullish() })
  .extend(TrackLanguages.shape);
export type MediaCard = z.infer<typeof MediaCard>;

/** An episode the provider lists that the library does not hold: enough to show
 * the gap with a title, a still and the day it airs. */
export const ListedEpisode = z.object({
  episode: z.number(),
  title: z.string().nullish(),
  overview: Prose.nullish(),
  airDate: z.string().nullish(),
  stillUrl: z.string().nullish(),
});
export type ListedEpisode = z.infer<typeof ListedEpisode>;

/** Episodes are sorted by episode number; `missing` holds the listed episodes
 * not on disk, in the same order. `name` is the season's own name, written by
 * hand, in its `season.nfo` or by TMDB, and never one that only numbers it. */
export const Season = z.object({
  number: z.number(),
  name: z.string().nullish(),
  overview: Prose.nullish(),
  episodes: z.array(MediaItem),
  posterUrl: z.string().nullish(),
  cast: z.array(CastMember).nullish(),
  missing: z.array(ListedEpisode).nullish(),
});
export type Season = z.infer<typeof Season>;

/** A TV show aggregate (not a file), built by grouping episodes during a scan. */
export const Show = CatalogEntry.extend({
  id: ShowId,
  seasonCount: z.number(),
  episodeCount: z.number(),
  progress: z.number().nullish(),
});
export type Show = z.infer<typeof Show>;

/** A show as the Series grid draws it (`GET /api/shows?view=card`): without cast
 * or crew, with the languages its episodes are heard and read in, and in
 * `episodeLanguages` each episode's own, listed once per set of languages. */
export const ShowCard = Show.extend(TrackLanguages.shape).extend({
  episodeLanguages: z.array(TrackLanguages).optional(),
});
export type ShowCard = z.infer<typeof ShowCard>;

/** `GET /api/shows/:id`. */
export const ShowDetail = z.object({
  show: Show,
  seasons: z.array(Season),
});
export type ShowDetail = z.infer<typeof ShowDetail>;

export const Library = z.object({
  id: LibraryId,
  name: z.string(),
  kind: LibraryKind,
  path: z.string(),
  itemCount: z.number(),
});
export type Library = z.infer<typeof Library>;

const Resume = z.object({
  positionMs: z.number(),
  durationMs: z.number().nullable(),
  updatedAt: z.string(),
});

/** A saved position. `resumable` is the server's verdict on picking it up:
 * past its resume threshold and not yet watched. A server older than the
 * verdict leaves it out. */
export const ProgressEntry = Resume.extend({ itemId: ItemId, resumable: z.boolean().optional() });
export type ProgressEntry = z.infer<typeof ProgressEntry>;

export const ContinueItem = Resume.extend({ item: MediaItem });
export type ContinueItem = z.infer<typeof ContinueItem>;

/** `GET /api/shows/:id/up-next`. */
export const UpNext = z.object({
  item: MediaItem,
  resume: z.boolean(),
});
export type UpNext = z.infer<typeof UpNext>;

export const MovieHit = z.object({ type: z.literal('movie'), item: MediaItem });
export const ShowHit = z.object({ type: z.literal('show'), show: Show });
export const EpisodeHit = z.object({ type: z.literal('episode'), item: MediaItem });

export const SectionItem = z.discriminatedUnion('type', [MovieHit, ShowHit]);
export type SectionItem = z.infer<typeof SectionItem>;

/** How a home section asks to be drawn. A layout this client does not know
 * reads as a rail, which is how the server serves it to a client that did not
 * ask for it. */
export const SectionLayout = z
  .enum([
    'rail',
    'wide',
    'ranked',
    'spotlight',
    'collection',
    'hero',
    'episodes',
    'stage',
    'because',
    'person',
    'mosaic',
    'dense',
    'lines',
    'ends',
    'shelf',
  ])
  .default('rail')
  .catch('rail');
export type SectionLayout = z.infer<typeof SectionLayout>;

/** The layouts a client can name in `?layouts=`: everything but the rail every
 * client draws. */
export type SectionLayoutRequest = Exclude<SectionLayout, 'rail'>;

/** The episodes a show gained: the latest of them, how many, and when. */
export const SectionArrival = z.object({
  season: z.number(),
  episode: z.number(),
  count: z.number(),
  at: z.string(),
});
export type SectionArrival = z.infer<typeof SectionArrival>;

const LeadPerson = z.object({
  type: z.literal('person'),
  name: z.string(),
  tmdbId: z.number().nullish(),
  photo: z.string().nullish(),
  /** Whether they made these titles rather than played in them. */
  directs: z.boolean(),
  /** How many of their titles the library holds, seen or not. */
  held: z.number(),
  seen: z.number(),
});

const SectionRail = z.object({
  id: z.string(),
  title: z.string(),
  reason: z.string().nullish(),
  layout: SectionLayout,
  notes: z.record(z.string(), z.string()).default({}),
  arrivals: z.record(z.string(), SectionArrival).default({}),
});

export const Section = SectionRail.extend({ items: z.array(SectionItem) });
export type Section = z.infer<typeof Section>;

const SectionCard = z.discriminatedUnion('type', [
  z.object({ type: z.literal('movie'), item: MediaCard }),
  ShowHit,
]);

/** What a section starts from: a title the viewer watched, or somebody. */
export const SectionLead = z.discriminatedUnion('type', [
  z.object({ type: z.literal('title'), entry: SectionCard }),
  LeadPerson,
]);
export type SectionLead = z.infer<typeof SectionLead>;

/** A home rail as a poster grid draws it (`GET /api/home?view=card`): a movie
 * is its `MediaCard`, a show keeps its shape without cast or crew. */
export const CardSection = SectionRail.extend({
  lead: SectionLead.nullish().catch(null),
  items: z.array(SectionCard),
});
export type CardSection = z.infer<typeof CardSection>;

/** `GET /api/health`. */
export const Health = z.object({
  status: z.string(),
  name: z.string().optional(),
  instanceId: z.string().optional(),
  bootId: z.string().optional(),
  version: z.string(),
  /** Absent from an older server. */
  minClient: z.string().optional(),
  build: z.number().optional(),
  commit: z.string().optional(),
  ffprobe: z.boolean(),
  libraries: z.number(),
  items: z.number(),
  shows: z.number(),
  updateChannel: z.string().optional(),
});
export type Health = z.infer<typeof Health>;

/** `GET /api/splash`: one cover of the anonymous sign-in slideshow. */
export const SplashEntry = z.object({
  kind: z.string(),
  title: z.string(),
  year: z.number().nullable(),
  backdropUrl: z.string(),
  rating: z.number().nullish(),
  posterUrl: z.string().nullish(),
  trending: z.boolean().default(false),
});
export type SplashEntry = z.infer<typeof SplashEntry>;

export const ServerInfo = z.object({
  name: z.string(),
  hostname: z.string(),
  version: z.string(),
  uptimeSec: z.number(),
  online: z.boolean(),
  sessions: z.number(),
});
export type ServerInfo = z.infer<typeof ServerInfo>;
