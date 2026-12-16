import type { TitleEdit } from '@kromatv/client/media';
import {
  originalLanguageCode,
  originalLanguageName,
  originCountryCode,
  originCountryName,
} from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { TitleDraft } from '#web/features/catalog/title-info/title-info-draft';

/** What names a country or a language for the reader: their words and the
 * locale countries are named in. */
export type OriginWords = Readonly<{ t: Translate; locale: string }>;

type Edit = Omit<TitleEdit, 'cast'>;

/** The draft with the codes of its countries and its language named for the
 * reader, as the form shows them. */
export function namedOrigin(draft: TitleDraft, { t, locale }: OriginWords): TitleDraft {
  const language = draft.originalLanguage && originalLanguageName(t, draft.originalLanguage);
  return {
    ...draft,
    countries: draft.countries?.map((text) => originCountryName(t, text, locale)) ?? null,
    originalLanguage: language || '',
  };
}

/** The edit with each country and the language named in the form sent as its
 * code. A country the form names that no code has goes as it was written. */
export function codedOrigin(edit: Edit, { t, locale }: OriginWords): Edit {
  const language = edit.originalLanguage && originalLanguageCode(t, edit.originalLanguage);
  return {
    ...edit,
    countries: edit.countries?.map((name) => originCountryCode(t, name, locale) ?? name) ?? null,
    originalLanguage: language || null,
  };
}

/** Whether the language written names none the form knows. */
export function unknownLanguage(t: Translate, text: string): boolean {
  return text.trim() !== '' && originalLanguageCode(t, text) === null;
}
