import { ClipModeSelect } from '@kromatv/app';
import { LOCALES } from '@kromatv/core';
import { useLocale, usePreviewClips, useSetLocale, useT } from '@kromatv/ui';
import { LanguagePicker, ListRow, Select, Switch } from '@kromatv/ui/kit';
import { NoteRow } from '#web/features/accounts/account/note-row.component';
import { RatingsCountryRow } from '#web/features/accounts/account/ratings-country-row.component';
import { TimeFormatRow } from '#web/features/accounts/account/time-format-row.component';
import { TrackLanguageRow } from '#web/features/accounts/account/track-language-row.component';
import { PrefRow, useSave } from '#web/features/accounts/account/ui';
import { useBlurPreference } from '#web/shared/lib/settings/blur-pref';

function InterfaceLanguageRow() {
  const t = useT();
  const locale = useLocale();
  const setLocale = useSetLocale();
  const label = t('account.uiLanguage');
  return (
    <PrefRow
      icon="language"
      label={label}
      desc={t('account.uiLanguageDesc')}
      control={
        <LanguagePicker.Root
          locales={LOCALES}
          label={label}
          value={locale}
          onValueChange={setLocale}
        >
          <LanguagePicker.Trigger />
        </LanguagePicker.Root>
      }
    />
  );
}

function BlurRow() {
  const t = useT();
  const [blur, setBlur] = useBlurPreference();
  return (
    <PrefRow
      icon="blur"
      label={t('settings.blur')}
      desc={t('settings.blurDesc')}
      control={<Switch label={t('settings.blur')} checked={blur} onCheckedChange={setBlur} />}
    />
  );
}

function PreviewClipsRow() {
  const t = useT();
  const { offered } = usePreviewClips();
  return offered ? (
    <PrefRow
      icon="photo-video"
      label={t('settings.previewClips')}
      desc={t('settings.previewClipsDesc')}
      control={
        <ClipModeSelect>
          <Select.Trigger />
        </ClipModeSelect>
      }
    />
  ) : null;
}

/** The languages of the interface, of the sound and of the subtitles, the clock
 * times are written on, whose age ratings are shown, and the blur and the
 * preview clips, which this device alone keeps. Each one is saved the moment it
 * is chosen. */
export function PreferencesCard() {
  const save = useSave();
  return (
    <ListRow.Group>
      <InterfaceLanguageRow />
      <TimeFormatRow save={save} />
      <BlurRow />
      <PreviewClipsRow />
      <TrackLanguageRow track="audioLanguage" save={save} />
      <TrackLanguageRow track="subtitleLanguage" save={save} />
      <RatingsCountryRow />
      {save.error ? <NoteRow text={save.error} color="danger" /> : null}
    </ListRow.Group>
  );
}
