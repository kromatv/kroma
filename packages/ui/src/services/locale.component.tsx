import { useDeviceStore } from '#ui/lib/device/device-store';
// Resolves and persists the active UI locale, then feeds it to <I18nProvider>.
// Shared by the web and TV apps. Precedence:
//   1. the signed-in account's preference (synced across devices), adopted on
//      sign-in / profile switch;
//   2. the device-level override the user last picked (localStorage);
//   3. the browser locale, else the project default (fr).
// A change is persisted to the device AND, when signed in, to the account.
//
// Tolerates a null client (the TV `connect` screen runs before a server is
// reached), so even pre-auth copy is translated.

import { type KromaClient, saveLocalePref } from '@kromatv/client';
import type { TimeFormat } from '@kromatv/client/accounts';
import { normalizeLocale } from '@kromatv/core';
import type { Locale } from '@kromatv/i18n';
import { type ReactNode, type RefObject, useEffect, useEffectEvent } from 'react';
import { useActiveLocale } from './active-locale.hook';
import { regionTimeFormat } from '#ui/lib/language/time-format';
import { I18nProvider } from './i18n';
import { TimeFormatProvider } from './time-format';

export interface LocaleProviderProps {
  /** API client whose Accept-Language is kept in sync. Null before a server is reached. */
  client: KromaClient | null;
  /** The signed-in account's language preference, or null/undefined when signed out. */
  accountLanguage?: string | null;
  /** The clock the signed-in account chose. Without one, the region the device names decides. */
  accountTimeFormat?: TimeFormat | null;
  /** Persist a manual change to the signed-in account. Omit when signed out. */
  onAccountChange?: (locale: Locale) => void;
  /** Mirror the locale onto `<html lang>` and its direction onto `<html dir>`.
   * Every DOM target wants it, the browser TVs included: a set's screen reader
   * reads `lang` to pick a pronunciation. No-ops where there is no document. */
  syncDocumentLanguage?: boolean;
  children: ReactNode;
}

type Account = Pick<LocaleProviderProps, 'client' | 'onAccountChange'>;

// Best effort: a choice the server does not hear still holds on this device.
function tellAccount({ client, onAccountChange }: Account, locale: Locale): void {
  if (onAccountChange) {
    onAccountChange(locale);
    client?.accounts.updateLanguage(locale).catch(() => {});
  }
}

// A signed-in account with no language of its own takes the device's, so
// server-rendered content (notifications, push) matches the UI. Keyed on the
// sign-in rather than on mount: auth usually resolves after the first render.
function useAccountWithoutLanguage(
  account: Account,
  { accountLocale, applied }: { accountLocale: Locale | null; applied: RefObject<Locale> },
): void {
  const tellApplied = useEffectEvent(() => tellAccount(account, applied.current));
  const missing = account.onAccountChange !== undefined && !accountLocale;
  useEffect(() => {
    if (missing) {
      tellApplied();
    }
  }, [missing]);
}

export function LocaleProvider({
  client,
  accountLanguage,
  accountTimeFormat,
  onAccountChange,
  syncDocumentLanguage,
  children,
}: Readonly<LocaleProviderProps>) {
  const storage = useDeviceStore();
  const accountLocale = normalizeLocale(accountLanguage);
  const { locale, applied, apply } = useActiveLocale({
    client,
    accountLocale,
    storage,
    syncDocumentLanguage,
  });
  useAccountWithoutLanguage({ client, onAccountChange }, { accountLocale, applied });

  // The signed-in account's preference is authoritative: adopt it whenever it
  // becomes known or changes (sign-in, profile switch, or an `me()` refresh that
  // pulled a change made on another device). A manual switch updates the account
  // too (handleChange), so this never reverts a deliberate choice; runs only when
  // accountLocale changes, so it leaves a signed-out device override alone.
  useEffect(() => {
    if (accountLocale) {
      apply(accountLocale);
      saveLocalePref(accountLocale, storage);
    }
  }, [accountLocale, apply, storage]);

  // Catches the client arriving after the locale did (the TV reaches a server
  // late).
  useEffect(() => {
    client?.setLocale(applied.current);
  }, [client, applied]);

  const handleChange = (next: Locale) => {
    apply(next);
    saveLocalePref(next, storage);
    tellAccount({ client, onAccountChange }, next);
  };

  return (
    <I18nProvider locale={locale} onLocaleChange={handleChange}>
      <TimeFormatProvider account={accountTimeFormat} device={regionTimeFormat(locale)}>
        {children}
      </TimeFormatProvider>
    </I18nProvider>
  );
}
