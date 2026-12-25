import {
  ANY_LANGUAGE,
  LANGUAGE_FILTER_ICON,
  type LanguageFilterControl,
  languageChoices,
  languageFilterLabel,
} from '@kromatv/core';
import { useT } from '#mobile/lib/i18n';
import { MenuChip } from './menu-chip.component';

/** A catalogue filter on the language a title is heard or read in: a chip that
 * names the pick and opens the languages the tab's titles carry, with how many
 * titles have each. */
export function LanguageChip(filter: Readonly<LanguageFilterControl>) {
  const { stream, languages, value, onValueChange } = filter;
  const t = useT();
  return (
    <MenuChip
      icon={LANGUAGE_FILTER_ICON[stream]}
      active={value !== undefined}
      label={languageFilterLabel(t, filter)}
      items={[
        {
          key: ANY_LANGUAGE,
          label: t('browse.anyLanguage'),
          active: value === undefined,
          onPress: () => onValueChange(undefined),
        },
        ...languageChoices(t, languages).map((choice) => ({
          key: choice.value,
          label: choice.label,
          detail: choice.note,
          active: choice.value === value,
          onPress: () => onValueChange(choice.value),
        })),
      ]}
    />
  );
}
