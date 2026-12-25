import {
  ANY_LANGUAGE,
  LANGUAGE_FILTER_ICON,
  LANGUAGE_FILTER_LABEL,
  type LanguageFilterControl,
  languageChoices,
  languageFilterLabel,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Chip, Select } from '@kromatv/ui/kit';
import { useState } from 'react';

/** A browse filter on the language a title is heard or read in: a chip that
 * names the pick and opens the languages the section has, with how many titles
 * have each. */
export function LanguageChip(filter: Readonly<LanguageFilterControl>) {
  const { stream, languages, value, onValueChange } = filter;
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <Select.Root
      open={open}
      onOpenChange={setOpen}
      presentation="dialog"
      label={t(LANGUAGE_FILTER_LABEL[stream])}
      value={value ?? ANY_LANGUAGE}
      onValueChange={(code) => onValueChange(code === ANY_LANGUAGE ? undefined : code)}
    >
      <Chip
        size="tv"
        variant="subtle"
        focusScale={1.06}
        active={value !== undefined}
        expanded={open}
        icon={LANGUAGE_FILTER_ICON[stream]}
        label={languageFilterLabel(t, filter)}
        onPress={() => setOpen(true)}
      />
      <Select.Item value={ANY_LANGUAGE} label={t('browse.anyLanguage')} />
      {languageChoices(t, languages).map((choice) => (
        <Select.Item key={choice.value} icon={LANGUAGE_FILTER_ICON[stream]} {...choice} />
      ))}
    </Select.Root>
  );
}
