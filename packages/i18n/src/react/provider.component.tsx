import {
  type ReactNode,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import {
  activeAppLocales,
  activeLocaleOverride,
  installAppLocales,
  onOverridesChange,
} from '../dev-overrides';
import type { AnyI18n } from '../i18n';
import type { Locale } from '../registry';
import { I18nContext, type I18nValue } from './context';

const localeOverrideOnServer = () => null;

export interface I18nProviderProps {
  /** The instance built by `createI18n`. */
  i18n: AnyI18n;
  /** Controlled: the app owns the resolved locale and `useSetLocale` asks for a
   *  change through `onLocaleChange` rather than setting it here. */
  locale: Locale;
  onLocaleChange?: (locale: Locale) => void;
  children: ReactNode;
}

export function I18nProvider({
  i18n,
  locale,
  onLocaleChange,
  children,
}: Readonly<I18nProviderProps>) {
  // One subscription for the tree: `useT` is called from hundreds of components.
  const version = useDeferredValue(
    useSyncExternalStore(i18n.subscribe, i18n.version, i18n.version),
  );
  const override = useSyncExternalStore(
    onOverridesChange,
    activeLocaleOverride,
    localeOverrideOnServer,
  );
  const active = (override as Locale | null) ?? locale;
  // During render: the children suspend on what is in flight, so the fetches start first.
  i18n.warm(active);
  // An inline handler would rebuild the translator on every render.
  const change = useRef(onLocaleChange);
  useEffect(() => {
    change.current = onLocaleChange;
  });
  useEffect(() => {
    const app = { codes: i18n.locales(), resolved: locale };
    installAppLocales(app);
    return () => {
      if (activeAppLocales() === app) {
        installAppLocales(null);
      }
    };
  }, [i18n, locale]);
  const value = useMemo<I18nValue>(
    () => ({
      i18n,
      locale: active,
      version,
      translator: (scope) => i18n.translator(active, scope) as never,
      setLocale: (next) => change.current?.(next),
    }),
    [i18n, active, version],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
