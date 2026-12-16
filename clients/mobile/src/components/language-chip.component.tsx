import {
  ANY_LANGUAGE,
  LANGUAGE_FILTER_LABEL,
  type LanguageCount,
  type LanguageStream,
  langName,
  languageChoices,
} from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { MenuChip } from './menu-chip.component';
import type { PopoverItem } from './popover-menu.component';

const ICON: Record<LanguageStream, IconName> = { audio: 'volume', subtitles: 'badge-cc' };

export interface LanguageChipProps {
  stream: LanguageStream;
  languages: LanguageCount[];
  value: string | undefined;
  onValueChange: (code: string | undefined) => void;
}

/** A catalogue filter on the language a title is heard or read in: a chip that
 * names the pick and opens the languages the tab's titles carry, with how many
 * titles have each. */
export function LanguageChip(props: Readonly<LanguageChipProps>) {
  const t = useT();
  return (
    <MenuChip
      icon={ICON[props.stream]}
      active={props.value !== undefined}
      label={chipLabel(t, props.value) ?? t(LANGUAGE_FILTER_LABEL[props.stream])}
      items={languageItems(t, props)}
    />
  );
}

function languageItems(t: Translate, props: Readonly<LanguageChipProps>): PopoverItem[] {
  const { languages, value, onValueChange } = props;
  return [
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
  ];
}

function chipLabel(t: Translate, value: string | undefined): string | undefined {
  return value ? (langName(t, value) ?? value) : undefined;
}
