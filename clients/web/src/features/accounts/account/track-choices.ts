import { LANG_NO_PREF, LANG_OFF, langOptions } from '@kromatv/core';
import type { MessageKey, Translate } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';
import type { TrackLanguage } from '#web/features/accounts/account/track-language';

interface TrackFace {
  name: MessageKey;
  desc: MessageKey;
  icon: IconName;
}

/** How a preferred language is shown wherever it is picked. */
export const TRACK_FACE: Record<TrackLanguage, TrackFace> = {
  audioLanguage: {
    name: 'account.audioLanguage',
    desc: 'account.audioDesc',
    icon: 'volume',
  },
  subtitleLanguage: {
    name: 'account.subtitleLanguage',
    desc: 'account.subtitleDesc',
    icon: 'badge-cc',
  },
};

interface TrackChoice {
  value: string;
  label: string;
}

/** What an account can prefer for `track`, named for `locale`: no preference,
 *  no subtitles at all, then every language by name. */
export function trackChoices(
  track: TrackLanguage,
  { t, locale }: Readonly<{ t: Translate; locale: string }>,
): TrackChoice[] {
  const off = { value: LANG_OFF, label: t('player.subtitlesOff') };
  return [
    { value: LANG_NO_PREF, label: t('account.noPreference') },
    ...(track === 'subtitleLanguage' ? [off] : []),
    ...langOptions(t, locale).map(({ code, label }) => ({ value: code, label })),
  ];
}
