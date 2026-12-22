import { LANG_OFF, langOptions, offeredLang } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';

/** One row of the language picker. `code` is there for a language, and absent
 *  from the choices that name none, which come first. */
export interface LangChoice {
  value: string | null;
  label: string;
  code?: string;
}

interface Offer {
  t: Translate;
  locale: string;
  offerOff?: boolean;
}

/** What the picker offers: no preference, no language at all with `offerOff`,
 *  then every language, sorted as the reader's own sorts them. */
export function langChoices({ t, locale, offerOff }: Offer): LangChoice[] {
  const off = { value: LANG_OFF, label: t('player.subtitlesOff') };
  return [
    { value: null, label: t('account.noPreference') },
    ...(offerOff ? [off] : []),
    ...langOptions(t, locale).map(({ code, label }) => ({ value: code, label, code })),
  ];
}

/** Whether a stored preference ticks this choice. Only the most specific one is
 *  ticked: `fr-CA` is "Français (Canada)", not "Français". */
export function isChosen({ value }: LangChoice, stored: string | null | undefined): boolean {
  if (value === null || value === LANG_OFF) {
    return value === (stored || null);
  }
  return value === offeredLang(stored);
}

function folded(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** The choices whose name or code holds what was typed, whatever its case or
 *  accents. Nothing typed keeps them all. */
export function searchLangs(choices: LangChoice[], typed: string): LangChoice[] {
  const wanted = folded(typed.trim());
  return choices.filter(({ label, code }) => folded(`${label} ${code ?? ''}`).includes(wanted));
}
