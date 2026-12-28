import type { AudioTrack } from '@kromatv/client/media';
import type { MessageKey, Translate } from '@kromatv/i18n';
import { channelLabel } from '../format/format';
import { offeredLang } from './lang';
import { type LangCode, PREF_LANGS } from './lang-table';

export function langKey(code?: string | null): MessageKey | null {
  const offered = offeredLang(code);
  return offered ? `lang.${offered}` : null;
}

export interface LangOption {
  code: LangCode;
  label: string;
}

/** {@link PREF_LANGS} as picker rows, labelled for `locale` and sorted by label
 * with that locale's collator. Built fresh per call. */
export function langOptions(t: Translate, locale?: string): LangOption[] {
  return PREF_LANGS.map((code) => ({ code, label: t(`lang.${code}`) })).sort(byLabel(locale));
}

function byLabel(locale?: string): (a: LangOption, b: LangOption) => number {
  try {
    const collator = new Intl.Collator(locale, { sensitivity: 'base' });
    return (a, b) => collator.compare(a.label, b.label);
  } catch {
    return (a, b) => {
      if (a.label === b.label) {
        return 0;
      }
      return a.label < b.label ? -1 : 1;
    };
  }
}

/** Localized language name for an ISO code (any spelling `langBase` knows, so
 * "fre"/"fra"/"fr-FR" all read "Français"), or the upper-cased code if unknown. */
export function langNameOf(t: Translate, code: string): string {
  const key = langKey(code);
  return key ? t(key) : code.toUpperCase();
}

/** {@link langNameOf}, or null when there is no code at all. */
export function langName(t: Translate, code: string | null | undefined): string | null {
  return code ? langNameOf(t, code) : null;
}

/** What a listener tells an audio track by, its codec left out: "Français ·
 * 5.1" (a stream `title` tag wins over the language name). Undefined when
 * nothing names it. */
export function audioTrackBrief(
  t: Translate,
  track: AudioTrack | null | undefined,
): string | undefined {
  const name = track?.title?.trim() || langName(t, track?.language);
  return [name, channelLabel(track?.channels)].filter(Boolean).join(' · ') || undefined;
}

/** Concise label for a selected audio track, language first: "Français · 5.1 ·
 * EAC3" (a stream `title` tag wins over the language name). Undefined when
 * there is no track. */
export function audioTrackLabel(
  t: Translate,
  track: AudioTrack | null | undefined,
): string | undefined {
  if (!track) {
    return undefined;
  }
  const label = [audioTrackBrief(t, track), track.codec?.toUpperCase()].filter(Boolean);
  return label.join(' · ') || undefined;
}
