// The kit's binding of @kromatv/i18n's React layer to whichever instance
// `./i18n-instance` names: KROMA's here, the host's in the published package.
// The provider is controlled: the app owns the resolved `locale`, and
// useSetLocale() bubbles a change request back through `onLocaleChange`.
//
// The standing-alone variants below cannot come from the engine, which has no
// ambient instance by design; they are what lets a kit component translate its
// own chrome without making the provider a mount requirement.

import type { Locale, Translate } from '@kromatv/i18n';
import { I18nContext, I18nProvider as Provider } from '@kromatv/i18n/react';
import { type ReactNode, useContext } from 'react';
import { DirectionRoot } from '#ui/lib/language/direction-root.component';
import { fallbackLocale, type KitI18n, providerI18n, translatorFor } from './i18n-instance';

export { useI18n, useLocale, useScopedT, useSetLocale, useT } from '@kromatv/i18n/react';

export interface I18nProviderProps {
  /** The instance owned by this app root; defaults to KROMA within this repo. */
  i18n?: KitI18n;
  locale: Locale;
  onLocaleChange?: (locale: Locale) => void;
  children: ReactNode;
}

export function I18nProvider({
  i18n = providerI18n(),
  locale,
  onLocaleChange,
  children,
}: Readonly<I18nProviderProps>) {
  if (!i18n) {
    return children;
  }
  return (
    <Provider i18n={i18n} locale={locale} onLocaleChange={onLocaleChange}>
      <DirectionRoot locale={locale}>{children}</DirectionRoot>
    </Provider>
  );
}

/** Like `useLocale`, but standing alone: outside an <I18nProvider> it is the
 * default locale rather than a throw. What a kit component formatting a number
 * reaches for, and the reason knowing the locale must not drag the catalogs in. */
export function useLocaleDefault(): Locale {
  return (useContext(I18nContext)?.locale as Locale) ?? fallbackLocale();
}

/** Like `useT`, but standing alone: outside an <I18nProvider> it speaks the
 * default locale instead of throwing. For the kit's own chrome (an overlay
 * backdrop's accessible name), which must not make the provider a mount
 * requirement for every consumer of a dialog. */
export function useTDefault(): Translate {
  const ctx = useContext(I18nContext);
  return ctx ? ctx.translator() : translatorFor(fallbackLocale());
}
