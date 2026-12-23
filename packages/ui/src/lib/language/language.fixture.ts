import { createTranslator } from '@kromatv/core';
import type { TVars, Translate } from '@kromatv/i18n';
import type { Language } from './language';

export const french: Language = { locale: 'fr', t: createTranslator('fr') };
export const english: Language = { locale: 'en', t: createTranslator('en') };
export const korean: Language = { locale: 'ko', t: createTranslator('ko') };
export const german: Language = { locale: 'de', t: createTranslator('de') };

const keyed: Translate = (key: string, vars?: TVars) => `${key}:${String(vars?.hours)}`;

/** A catalog that has none of what a formatter asks it for: it answers with the key and the hours. */
export const wordless: Language = { locale: 'fr', t: keyed };
