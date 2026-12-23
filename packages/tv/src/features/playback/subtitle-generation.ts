import { GEN_LANGS, type GenerateReq, type SubtitleId } from '@kromatv/client/subtitles';
import type { SubtitleGenRequest } from '@kromatv/ui';

/** A track a translation can start from: one with a file, made here or not. */
interface SourceTrack {
  index: number;
  url: string | null;
  subId?: SubtitleId;
}

function sourceOf(tracks: readonly SourceTrack[], index: number | undefined) {
  const source = tracks.find((track) => track.index === index && track.url);
  if (!source) {
    return null;
  }
  return source.subId ? { sourceSubId: source.subId } : { sourceTrack: source.index };
}

/** What to ask the server for, from what the player's panel asked: the first
 * language it can write when none was named, and `null` when the track to
 * translate is not one of `tracks`. */
export function generationOf(
  { mode, lang, quality = 'balanced', sourceIndex }: SubtitleGenRequest,
  tracks: readonly SourceTrack[],
): GenerateReq | null {
  const target = GEN_LANGS.find(({ code }) => code === lang) ?? GEN_LANGS[0];
  if (!target) {
    return null;
  }
  if (mode === 'transcribe') {
    return { mode, lang: target.label, spokenLang: target.code, quality };
  }
  const source = sourceOf(tracks, sourceIndex);
  return source && { mode, lang: target.label, ...source };
}
