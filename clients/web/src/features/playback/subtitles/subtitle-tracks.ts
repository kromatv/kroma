import type { DownloadedSub, GenerateReq } from '@kromatv/client/subtitles';
import { GEN_LANGS } from '@kromatv/client/subtitles';
import { langName } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { PlayerSub, SubtitleGenRequest } from '@kromatv/ui';
import type { SubtitleView } from '#web/shared/lib/connection/api';

const FIRST_DOWNLOADED = 1000;

type ResolveUrl = (url: string) => string | null;

/** The index the player knows the downloaded track at `position` by: past 1000,
 * where no embedded track is. */
export function downloadedIndex(position: number): number {
  return FIRST_DOWNLOADED + position;
}

export function downloadedTracks(
  downloaded: readonly DownloadedSub[],
  resolveUrl: ResolveUrl,
): SubtitleView[] {
  return downloaded.map((sub, position) => ({
    index: downloadedIndex(position),
    language: sub.language,
    codec: 'SRT',
    url: resolveUrl(sub.url) ?? sub.url,
    downloaded: true,
    label: sub.label,
    subId: sub.id,
    provider: sub.provider,
  }));
}

/** The tracks the player can draw: those with a text to fetch that has not failed. */
export function playableTracks(
  tracks: readonly SubtitleView[],
  failed: ReadonlySet<number>,
): PlayerSub[] {
  return tracks
    .filter((track) => track.url && !failed.has(track.index))
    .map((track) => ({
      index: track.index,
      language: track.language,
      label: track.label,
      title: track.title,
      codec: track.codec,
      url: track.url,
      pictures: track.pictures,
      ai: Boolean(track.downloaded),
      selectable: true,
      subId: track.subId,
    }));
}

/** The selection once the downloaded track at `position` is gone and the ones
 * after it moved down by one. */
export function selectionAfterDelete(active: number | null, position: number): number | null {
  const deleted = downloadedIndex(position);
  if (active === null || active < deleted) {
    return active;
  }
  return active === deleted ? null : active - 1;
}

/** What to ask the server for, or null when there is no text to
 * translate from. An unknown language falls back to the first one. */
export function generationRequest(
  asked: SubtitleGenRequest,
  tracks: readonly SubtitleView[],
): GenerateReq | null {
  const target = GEN_LANGS.find((lang) => lang.code === asked.lang) ?? GEN_LANGS[0];
  if (asked.mode === 'transcribe') {
    return {
      mode: 'transcribe',
      lang: target.label,
      spokenLang: target.code,
      quality: asked.quality ?? 'balanced',
    };
  }
  const source = tracks.find((track) => track.index === asked.sourceIndex && isText(track));
  return source ? { mode: 'translate', lang: target.label, ...sourceOf(source) } : null;
}

const isText = ({ url, pictures }: SubtitleView): boolean => Boolean(url) && !pictures;

function sourceOf(track: SubtitleView): Pick<GenerateReq, 'sourceSubId' | 'sourceTrack'> {
  return track.subId ? { sourceSubId: track.subId } : { sourceTrack: track.index };
}

export function subtitleLabel(
  t: Translate,
  tracks: readonly SubtitleView[],
  activeIndex: number | null,
): string {
  if (activeIndex === null) {
    return t('player.subtitlesOff');
  }
  const active = tracks.find((track) => track.index === activeIndex);
  return active?.label || langName(t, active?.language) || t('player.langUnknown');
}
