import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { audioTracksOf } from '../../hevc/audio-support';
import { preferredAudioIndex, preferredSubIndex } from '../../i18n/lang';
import type { GoogleCastChoice } from './plan';
import { castableSubtitles, startingAudioIndex } from './tracks';

interface LanguagePrefs {
  audioLanguage?: string | null;
  subtitleLanguage?: string | null;
}

async function languagePrefs(client: KromaClient): Promise<LanguagePrefs | null> {
  try {
    return (await client.accounts.me()).user;
  } catch {
    return null;
  }
}

/** The tracks a cast opens on: the account's audio and subtitle languages
 *  where the title has them, else its default audio and no subtitle. */
export async function openingChoice(
  client: KromaClient,
  item: MediaItem,
): Promise<GoogleCastChoice> {
  const prefs = await languagePrefs(client);
  const drawable = castableSubtitles(item).map(({ index, track }) => ({
    index,
    language: track.language,
    title: track.title,
    forced: track.forced,
    url: 'webvtt',
  }));
  return {
    audioIndex:
      preferredAudioIndex(audioTracksOf(item), prefs?.audioLanguage) ?? startingAudioIndex(item),
    subtitleIndex: preferredSubIndex(drawable, prefs?.subtitleLanguage),
  };
}
