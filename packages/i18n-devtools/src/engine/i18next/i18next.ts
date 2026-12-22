import type { Engine } from '../engine';
import { Inspection } from './inspection';
import { activeLocale, type I18n } from './instance';

export type { I18n } from './instance';

function supportedLocales({ options, services }: I18n): string[] {
  if (Array.isArray(options.supportedLngs)) {
    return options.supportedLngs.filter((code) => code !== 'cimode');
  }
  return Object.keys(services?.resourceStore?.data ?? {});
}

function pluralCategory({ services }: I18n, locale: string, count: number): string {
  const suffix = services?.pluralResolver?.getSuffix(locale, count) ?? '';
  return suffix.replace(/^_/, '');
}

function localeOverride(instance: I18n): Engine['overrideLocale'] {
  let original: string | null = null;
  return (locale) => {
    const next = locale ?? original;
    original = locale === null ? null : (original ?? activeLocale(instance));
    if (next !== null) {
      void instance.changeLanguage(next);
    }
  };
}

/**
 * Inspection goes through a post-processor named `kroma-i18n-devtools`,
 * appended to whatever `postProcess` the app already set and taken back off on
 * `inspect(null)`. Each flip emits `languageChanged`, the event react-i18next
 * re-renders on.
 *
 * `holes` come from scanning the rendered text for the instance's own
 * interpolation delimiters, which works because i18next keeps a placeholder it
 * was given no value for (`skipOnVariables`, its default). An instance that
 * turns that off reports none, and the adapter never reads
 * `missingInterpolationHandler`.
 */
export function i18next(instance: I18n): Engine {
  const inspection = new Inspection(instance);
  return {
    name: 'i18next',
    locales: () => supportedLocales(instance),
    activeLocale: () => activeLocale(instance),
    inspect: (inspector) => inspection.switchTo(inspector),
    overrideLocale: localeOverride(instance),
    categoryOf: (locale, count) => pluralCategory(instance, locale, count),
  };
}
