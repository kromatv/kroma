import { createContext, use, useContext, useMemo } from 'react';
import type { AnyI18n, ScopedTranslate } from '../i18n';
import type { Locale, MessageKey, Translate } from '../registry';

/** What a provider hands down. `version` changes when a scope is added or a
 *  dev switch moves; it is carried rather than derived because it is what
 *  rebuilds `translator` beside it, and a memoiser that cannot see a value
 *  being read will prune the dependency and serve a stale translator. The
 *  provider watches the store once, on behalf of every consumer, rather than
 *  each of them opening its own subscription. */
export interface I18nValue {
  i18n: AnyI18n;
  locale: Locale;
  version: number;
  translator: (scope?: string) => ScopedTranslate<MessageKey>;
  setLocale: (locale: Locale) => void;
}

export const I18nContext = createContext<I18nValue | null>(null);

function useI18nValue(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) {
    throw new Error('useT/useLocale must be used within <I18nProvider>');
  }
  return value;
}

function useSettled(): I18nValue {
  'use no memo';
  const value = useI18nValue();
  const { i18n, locale } = value;
  use(useMemo(() => i18n.ready(locale), [i18n, locale]));
  return value;
}

/**
 * A translator for the active locale. Waits, behind the nearest Suspense
 * boundary, for the catalogs the screen's chunk announced to land in that
 * locale, so no key is painted. A view already drawn waits for none that
 * another chunk announces later, and stays on screen.
 *
 * Pass a scope to read a runtime-added catalog first, which is how a module
 * reads its own messages while still falling back to the app's. A catalog that
 * arrives after first paint re-renders through the provider, so it does not
 * leave its keys showing.
 */
// The scoped signature first: overloads resolve top down, while `ReturnType<typeof useT>` reads
// the last one, which stays `Translate`.
export function useT(scope: string): ScopedTranslate<MessageKey>;
export function useT(): Translate;
export function useT(scope?: string): ScopedTranslate<MessageKey> {
  return useSettled().translator(scope);
}

/** A factory for scoped translators, for a view that renders rows belonging to
 *  several scopes at once and so cannot call {@link useT} once per row. */
export function useScopedT(): (scope: string) => ScopedTranslate<MessageKey> {
  return useSettled().translator;
}

export function useLocale(): Locale {
  return useI18nValue().locale;
}

/** A no-op unless the provider was given an `onLocaleChange`. */
export function useSetLocale(): (locale: Locale) => void {
  return useI18nValue().setLocale;
}

/** The instance itself, for the caller that needs `add` when a module loads. */
export function useI18n(): AnyI18n {
  return useI18nValue().i18n;
}
