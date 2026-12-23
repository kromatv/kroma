import type { Locale, Translate } from '@kromatv/i18n';

/** The reader's language as a formatter needs it: the tag `Intl` formats in,
 *  and the translator whose catalogs write what `Intl` does not. */
export interface Language {
  readonly locale: Locale;
  readonly t: Translate;
}
