import type { AdminLibrary } from '@kromatv/client/library';
import { langNameOf } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useLocale, useT } from '@kromatv/ui';
import { Field, Select } from '@kromatv/ui/kit';

/** The languages a library shows its titles in, `null` where none is chosen. */
export type LibraryLanguages = Pick<AdminLibrary, 'language' | 'secondLanguage'>;

const NOT_CHOSEN = 'none';

interface LanguageSelectProps {
  label: MessageKey;
  hint: MessageKey;
  unset: MessageKey;
  value: string | null;
  offered: readonly string[];
  onChange: (language: string | null) => void;
}

function useNamed(codes: readonly string[]) {
  const t = useT();
  const locale = useLocale();
  return codes
    .map((code) => ({ code, name: langNameOf(t, code) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}

function LanguageSelect(props: Readonly<LanguageSelectProps>) {
  const t = useT();
  const named = useNamed(props.offered);
  return (
    <Field.Root label={t(props.label)}>
      <Select.Root
        label={t(props.label)}
        value={props.value ?? NOT_CHOSEN}
        onValueChange={(next) => props.onChange(next === NOT_CHOSEN ? null : next)}
      >
        <Select.Trigger />
        <Select.Item value={NOT_CHOSEN} label={t(props.unset)} />
        {named.map(({ code, name }) => (
          <Select.Item key={code} value={code} label={name} />
        ))}
      </Select.Root>
      <Field.Hint>{t(props.hint)}</Field.Hint>
    </Field.Root>
  );
}

function SecondLanguage({ value, offered, onChange }: Readonly<LibraryLanguagesProps>) {
  return (
    <LanguageSelect
      label="admin.librarySecondLanguage"
      hint="admin.librarySecondLanguageHint"
      unset="common.none"
      value={value.secondLanguage}
      offered={offered.filter((code) => code !== value.language)}
      onChange={(secondLanguage) => onChange({ ...value, secondLanguage })}
    />
  );
}

interface LibraryLanguagesProps {
  value: LibraryLanguages;
  offered: readonly string[];
  onChange: (languages: LibraryLanguages) => void;
}

/** Chooses the language everyone reads a library's titles in, and the one that
 *  stands in for it. Draws nothing where the server offers no language. */
export function LibraryLanguagesFields(props: Readonly<LibraryLanguagesProps>) {
  const { value, offered, onChange } = props;
  if (offered.length === 0) {
    return null;
  }
  const choose = (language: string | null) => {
    const kept = language !== null && language !== value.secondLanguage;
    onChange({ language, secondLanguage: kept ? value.secondLanguage : null });
  };
  return (
    <>
      <LanguageSelect
        label="admin.libraryLanguage"
        hint={value.language ? 'admin.libraryLanguageHint' : 'admin.libraryLanguageEachHint'}
        unset="admin.libraryLanguageEach"
        value={value.language}
        offered={offered}
        onChange={choose}
      />
      {value.language ? <SecondLanguage {...props} /> : null}
    </>
  );
}
