import type { KromaClient } from '@kromatv/client';
import { deviceLocale } from '@kromatv/core';
import type { Locale } from '@kromatv/i18n';
import { type RefObject, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { DeviceStore } from '#ui/lib/device/device-store';
import { setDocumentLanguage } from '#ui/lib/dom/dom';

interface ActiveLocaleOptions {
  client: KromaClient | null;
  accountLocale: Locale | null;
  storage: DeviceStore | null;
  syncDocumentLanguage: boolean | undefined;
}

interface ActiveLocale {
  locale: Locale;
  /** The locale applied last, which on the commit that adopts one is ahead of `locale`. */
  applied: RefObject<Locale>;
  apply: (next: Locale) => void;
}

function useDocumentLanguage(
  locale: Locale,
  { syncDocumentLanguage }: Pick<ActiveLocaleOptions, 'syncDocumentLanguage'>,
): (next: Locale) => void {
  const mirror = useCallback(
    (next: Locale) => {
      if (syncDocumentLanguage) {
        setDocumentLanguage(next);
      }
    },
    [syncDocumentLanguage],
  );
  useEffect(() => {
    mirror(locale);
  }, [locale, mirror]);
  return mirror;
}

/** The locale on screen, right from the first render: a catalog is fetched per
 * locale rendered, so starting in the default and switching after hydration would
 * download two languages. On the server there is no navigator or storage, so it
 * resolves to the default there, and the prerendered shell carries no translated
 * markup for the two to disagree on. */
export function useActiveLocale(options: Readonly<ActiveLocaleOptions>): ActiveLocale {
  const { client, accountLocale, storage } = options;
  const [locale, setLocale] = useState<Locale>(() => accountLocale ?? deviceLocale(storage));
  const mirror = useDocumentLanguage(locale, options);

  // The client's Accept-Language moves in the same step as the state, never in a
  // later effect: a consumer's own effect runs before this component's, and would
  // refetch under the old header.
  const applied = useRef<Locale>(locale);
  const apply = useCallback(
    (next: Locale) => {
      applied.current = next;
      setLocale(next);
      client?.setLocale(next);
      mirror(next);
    },
    [client, mirror],
  );

  const tellClient = useEffectEvent(() => {
    if (accountLocale) {
      return;
    }
    const detected = deviceLocale(storage);
    applied.current = detected;
    client?.setLocale(detected);
  });
  useEffect(() => {
    tellClient();
  }, []);

  return { locale, applied, apply };
}
