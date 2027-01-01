import type { SongHeard, Stretch } from '@kromatv/client/media';
import type { MessageKey } from '@kromatv/i18n';
import { formatTimecode } from '#ui/lib/language/intl';

/** Somebody of the cast, and when they are seen. */
export interface PersonSeen {
  /** Tells them from the others of the cast. */
  id: string;
  name: string;
  /** Their number on TMDB, for the host to open their page. */
  tmdbId?: number | null;
  character?: string | null;
  photo?: string | null;
  seen: readonly Stretch[];
}

/** Who is on screen and what is heard, all along a film. */
export interface OnScreenData {
  cast: readonly PersonSeen[];
  songs: readonly SongHeard[];
}

/** {@link OnScreenData} at one moment. */
export interface OnScreenNow {
  cast: readonly PersonSeen[];
  song: SongHeard | null;
}

/** Whether `ms` is in `stretch`. */
export const covers = ({ startMs, endMs }: Stretch, ms: number): boolean =>
  ms >= startMs && ms < endMs;

/** The second in the middle of a scene, where its picture is taken. */
export const middleOf = ({ startMs, endMs }: Stretch): number => (startMs + endMs) / 2000;

const MINUTE_MS = 60_000;

/** How long a scene is said to be, in milliseconds: a minute for a shorter one. */
export const lengthOf = ({ startMs, endMs }: Stretch): number =>
  Math.max(MINUTE_MS, endMs - startMs);

/** Who is on screen and the song heard at `ms`. Of two songs, the one that began last. */
export function onScreenAt({ cast, songs }: OnScreenData, ms: number): OnScreenNow {
  return {
    cast: cast.filter(({ seen }) => seen.some((scene) => covers(scene, ms))),
    song: songs.reduce<SongHeard | null>((last, heard) => (covers(heard, ms) ? heard : last), null),
  };
}

/** One part of the list of a film: who is in it and the songs, under its title. */
export interface OnScreenPart {
  title: MessageKey;
  cast: readonly PersonSeen[];
  songs: readonly SongHeard[];
}

/** The list of a film as it is read at `ms`: this scene, which is there even when empty,
 *  then the rest of the cast and the other songs. */
export function onScreenParts(data: OnScreenData, ms: number): OnScreenPart[] {
  const { cast, song } = onScreenAt(data, ms);
  const others: OnScreenPart[] = [
    {
      title: 'player.onScreenOthers',
      cast: data.cast.filter((person) => !cast.includes(person)),
      songs: [],
    },
    {
      title: 'player.onScreenSongs',
      cast: [],
      songs: data.songs.filter((heard) => heard !== song),
    },
  ];
  return [
    { title: 'player.onScreenNow', cast, songs: song ? [song] : [] },
    ...others.filter((part) => part.cast.length + part.songs.length > 0),
  ];
}

/** Whether there is anything to say of the film. */
export const saysAnything = (data: OnScreenData | undefined): data is OnScreenData =>
  data !== undefined && data.cast.length + data.songs.length > 0;

/** Who plays a song and the time it starts at, on one line. */
export const songFacts = ({ artist, startMs }: SongHeard): string =>
  [artist, formatTimecode(startMs / 1000)].filter(Boolean).join(' · ');

/** A song and who plays it, on one line. */
export const songLine = ({ title, artist }: SongHeard): string =>
  [title, artist].filter(Boolean).join(' · ');
