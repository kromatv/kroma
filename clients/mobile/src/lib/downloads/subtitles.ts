import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { isTextSubtitle, matchesLang, stretchUrl } from '@kromatv/core';
import { getLocales } from 'expo-localization';
import { mediaPath } from './paths';
import { takeSmallFile } from './small-file';
import type { OfflineSub } from './store';

// Past the tracks of the file, so the two sets of indices never collide.
const FIRST_GENERATED = 1000;
const WHOLE_FILM_SEC = 6 * 3600;

interface Offered extends OfflineSub {
  url: string;
}

function textTracks({ media }: KromaClient, { id, subtitles }: MediaItem): Offered[] {
  return subtitles.flatMap(({ codec, language, title, forced }, index) => {
    const track = { index, language, title, forced, path: mediaPath(id, `e${index}.vtt`) };
    return isTextSubtitle(codec) ? [{ ...track, url: media.subtitleUrl(id, index) }] : [];
  });
}

async function viewerLanguages(client: KromaClient): Promise<(string | null | undefined)[]> {
  const { user } = await client.accounts.me().catch(() => ({ user: null }));
  const phone = getLocales()[0]?.languageTag;
  return [user?.subtitleLanguage, user?.audioLanguage, user?.language ?? phone];
}

// In the viewer's languages alone: a disc has them in thirty, of several megabytes each.
async function discTracks(client: KromaClient, { id, subtitles }: MediaItem): Promise<Offered[]> {
  const drawn = subtitles.flatMap(({ language, title, forced, pictures }, index) => {
    const track = { index, language, title, forced, path: mediaPath(id, `e${index}.json`) };
    const url = () => client.media.subtitlePicturesUrl(id, index, WHOLE_FILM_SEC);
    return pictures ? [{ ...track, pictures: WHOLE_FILM_SEC, url: stretchUrl(url(), 0) }] : [];
  });
  if (drawn.length < 2) {
    return drawn;
  }
  const languages = await viewerLanguages(client);
  const theirs = drawn.filter(({ language }) =>
    languages.some((wanted) => matchesLang(wanted, language)),
  );
  return theirs.length > 0 ? theirs : drawn.slice(0, 1);
}

async function generatedTracks(client: KromaClient, { id }: MediaItem): Promise<Offered[]> {
  const generated = await client.subtitles.downloaded(id).catch(() => []);
  return generated.map(({ language, label, url }, nth) => ({
    index: FIRST_GENERATED + nth,
    language,
    label,
    ai: true,
    path: mediaPath(id, `g${nth}.vtt`),
    url: client.media.artwork.resolve(url) ?? url,
  }));
}

async function take({ url, ...track }: Offered): Promise<OfflineSub[]> {
  const answer = await takeSmallFile(url, track.path).catch(() => null);
  return answer?.status === 200 ? [track] : [];
}

/** The subtitles of a title, saved on the phone one after the other: all that are
 *  text, those the server generated, and of a disc's pictures the ones in the
 *  viewer's languages. One that cannot be had is left out. */
export async function fetchSubtitles(client: KromaClient, item: MediaItem): Promise<OfflineSub[]> {
  const [discs, generated] = await Promise.all([
    discTracks(client, item),
    generatedTracks(client, item),
  ]);
  return [...textTracks(client, item), ...discs, ...generated].reduce<Promise<OfflineSub[]>>(
    async (taken, track) => [...(await taken), ...(await take(track))],
    Promise.resolve([]),
  );
}
