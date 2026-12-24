import { LANG_OFF, langName } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { type IconName, ListRow } from '@kromatv/ui/kit';
import { useRef, useState } from 'react';
import {
  type LangPickerRef,
  LangPickerSheet,
} from '#mobile/components/lang-picker-sheet.component';
import { useT } from '#mobile/lib/i18n';
import { useLangPrefs } from '#mobile/lib/lang-prefs.hook';
import { useSession } from '#mobile/lib/session';
import { SettingRow } from '#mobile/components/setting-row.component';

type Track = 'audio' | 'subtitle';

interface LanguageRowProps {
  track: Track;
  code: string | null | undefined;
  onPress(): void;
}

const FACE: Record<Track, { icon: IconName; label: MessageKey }> = {
  audio: { icon: 'volume', label: 'account.audioLanguage' },
  subtitle: { icon: 'badge-cc', label: 'account.subtitleLanguage' },
};

function LanguageRow({ track, code, onPress }: Readonly<LanguageRowProps>) {
  const t = useT();
  const { icon, label } = FACE[track];
  const name = langName(t, code) ?? t('account.noPreference');
  const value = code === LANG_OFF ? t('player.subtitlesOff') : name;
  return <SettingRow icon={icon} label={t(label)} value={value} ends="sheet" onPress={onPress} />;
}

function useKeptLanguages() {
  const { user } = useSession();
  const { setAudio, setSubtitle } = useLangPrefs();
  return {
    audio: { code: user?.audioLanguage, save: setAudio },
    subtitle: { code: user?.subtitleLanguage, save: setSubtitle },
  };
}

/** The languages this profile's titles play in: a row for the sound, a row for
 *  the subtitles, and the picker both open. */
export function PlaybackLanguages() {
  const t = useT();
  const kept = useKeptLanguages();
  const [picking, setPicking] = useState<Track>('audio');
  const sheet = useRef<LangPickerRef>(null);
  const open = (track: Track) => () => {
    setPicking(track);
    sheet.current?.present();
  };
  const keep = (code: string | null) => {
    sheet.current?.dismiss();
    kept[picking].save(code);
  };

  return (
    <>
      <ListRow.Group>
        <LanguageRow track="audio" code={kept.audio.code} onPress={open('audio')} />
        <LanguageRow track="subtitle" code={kept.subtitle.code} onPress={open('subtitle')} />
      </ListRow.Group>
      <LangPickerSheet
        ref={sheet}
        title={t(FACE[picking].label)}
        value={kept[picking].code}
        offerOff={picking === 'subtitle'}
        onPick={keep}
      />
    </>
  );
}
