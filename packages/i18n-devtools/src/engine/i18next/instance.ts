export interface Resolution {
  res?: unknown;
  exactUsedKey?: string;
  usedLng?: string;
  usedNS?: string;
  usedParams?: Record<string, unknown>;
}

export interface TranslateOptions {
  lng?: string;
  i18nResolved?: Resolution;
}

export interface PostProcessor {
  type: 'postProcessor';
  name: string;
  process(value: string, key: string, options: TranslateOptions): string;
}

export interface I18nOptions {
  postProcess?: string | string[];
  postProcessPassResolved?: boolean;
  supportedLngs?: string[] | false;
  interpolation?: { prefix?: string; suffix?: string };
}

/** The slice of an i18next instance the adapter reads and drives. */
export interface I18n {
  language: string;
  resolvedLanguage?: string;
  options: I18nOptions;
  services?: {
    resourceStore?: { data?: Record<string, unknown> };
    pluralResolver?: { getSuffix(locale: string, count: number): string };
  };
  use(module: PostProcessor): unknown;
  emit(event: string, locale: string): void;
  changeLanguage(locale: string): Promise<unknown>;
}

/** The locale the instance settled on, before any override. */
export function activeLocale({ resolvedLanguage, language }: I18n): string {
  return resolvedLanguage ?? language;
}
