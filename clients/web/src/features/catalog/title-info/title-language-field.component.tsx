import { originalLanguageName, originalLanguageNames } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Combobox, Field } from '@kromatv/ui/kit';
import type { ReadyInfo } from '#web/features/catalog/title-info/title-info-fields.component';
import { resetAction } from '#web/features/catalog/title-info/title-info-reset';
import { unknownLanguage } from '#web/features/catalog/title-info/title-origin-draft';

function usePageLanguage(info: ReadyInfo) {
  const t = useT();
  const code = info.loaded.originalLanguage === '' ? info.shown?.originalLanguage : null;
  return code ? (originalLanguageName(t, code) ?? undefined) : undefined;
}

/** The language a film or a show was made in: one of the languages offered as
 * the person types, named in their language, or what the page shows in grey. */
export function LanguageField({ info }: Readonly<{ info: ReadyInfo }>) {
  const t = useT();
  const locale = useLocale();
  const text = info.draft.originalLanguage;
  const change = info.change('originalLanguage');
  const placeholder = usePageLanguage(info) ?? t('titleInfo.languagePlaceholder');
  const error = unknownLanguage(t, text) ? t('titleInfo.languageUnknown') : undefined;
  const reset = info.loaded.originalLanguage !== '' && text === '';
  const note = t(reset ? 'titleInfo.resetNote' : 'titleInfo.originalLanguageHint');
  return (
    <Field.Root label={t('titleInfo.originalLanguage')} error={error}>
      <Combobox.Root value={text} onValueChange={change} placeholder={placeholder}>
        {originalLanguageNames(t, locale).map((name) => (
          <Combobox.Item key={name} value={name} />
        ))}
      </Combobox.Root>
      {resetAction(t('titleInfo.reset'), text === '' ? null : () => change(''))}
      <Field.Hint>{note}</Field.Hint>
    </Field.Root>
  );
}
