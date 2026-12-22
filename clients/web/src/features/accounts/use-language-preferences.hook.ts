import { LOCALES, localeChoices, sortLocales } from '@kromatv/core';
import { prefValue } from '@kromatv/core/react';
import { flagRegion, type Translate } from '@kromatv/i18n';
import { useLocale, useSetLocale } from '@kromatv/ui';
import { useMemo } from 'react';
import { TRACK_FACE, trackChoices } from '#web/features/accounts/account/track-choices';
import {
  saveTrackLanguage,
  type TrackLanguage,
} from '#web/features/accounts/account/track-language';
import type { ChoicePreference } from '#web/features/accounts/preference-commands';
import { useAuth } from '#web/shared/lib/providers/auth';

const KEYWORDS: Record<TrackLanguage, string> = {
  audioLanguage: 'audio sound son voice voix dub doublage',
  subtitleLanguage: 'subtitles sous-titres captions cc',
};

function useInterfaceLanguage(t: Translate): ChoicePreference {
  const locale = useLocale();
  const setLocale = useSetLocale();
  const choices = useMemo(() => sortLocales(localeChoices(LOCALES, t), locale), [t, locale]);
  return {
    id: 'locale',
    name: t('account.uiLanguage'),
    icon: 'language',
    keywords: 'language langue interface',
    current: locale,
    choices: choices.map((choice) => ({
      value: choice.code,
      label: choice.endonym,
      subtitle: choice.name === choice.endonym ? undefined : choice.name,
      flag: flagRegion(choice.code) ?? undefined,
      lang: choice.code,
      pick: () => setLocale(choice.code),
    })),
  };
}

function useTrackLanguage(t: Translate, track: TrackLanguage): ChoicePreference {
  const auth = useAuth();
  const locale = useLocale();
  const choices = useMemo(() => trackChoices(track, { t, locale }), [track, t, locale]);
  const { name, icon } = TRACK_FACE[track];
  return {
    id: track,
    name: t(name),
    icon,
    keywords: KEYWORDS[track],
    current: prefValue(auth.user?.[track] ?? null),
    choices: choices.map(({ value, label }) => ({
      value,
      label,
      pick: () => saveTrackLanguage(auth, track, value),
    })),
    done: t('common.saved'),
  };
}

/** The account's three languages as the command menu offers them: the interface's,
 *  each with its flag and its own name and applied as the account page applies it, then
 *  the preferred audio and subtitle languages, saved on the account. */
export function useLanguagePreferences(t: Translate): {
  screen: ChoicePreference;
  tracks: ChoicePreference[];
} {
  const audio = useTrackLanguage(t, 'audioLanguage');
  const subtitles = useTrackLanguage(t, 'subtitleLanguage');
  return { screen: useInterfaceLanguage(t), tracks: [audio, subtitles] };
}
