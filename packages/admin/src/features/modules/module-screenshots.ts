import type { StoreModule } from '@kromatv/client/modules';

const FALLBACK = 'en';

/** The pictures of a module's pages in `locale`: in the language asked for,
 *  else the one it belongs to (`fr` for `fr-CH`), else in English. */
export function screenshotsOf(
  entry: Pick<StoreModule, 'screenshots'> | undefined,
  locale: string,
): string[] {
  const shown = entry?.screenshots ?? {};
  const language = locale.split('-')[0] ?? locale;
  return shown[locale] ?? shown[language] ?? shown[FALLBACK] ?? [];
}
