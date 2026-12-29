import type { KromaClient } from '@kromatv/client';
import type { Locale } from '@kromatv/i18n';
import { LocaleProvider as UiLocaleProvider } from '@kromatv/ui';
import type { ReactNode } from 'react';
import { useAuth } from '#tv/shared/providers/auth';

export function LocaleProvider({
  client,
  children,
}: Readonly<{ client: KromaClient | null; children: ReactNode }>) {
  const { user, updateUser } = useAuth();
  return (
    <UiLocaleProvider
      client={client}
      accountLanguage={user?.language}
      accountTimeFormat={user?.timeFormat}
      onAccountChange={user ? (next: Locale) => updateUser({ language: next }) : undefined}
      // A set's screen reader picks its voice from the page's `lang`.
      syncDocumentLanguage
    >
      {children}
    </UiLocaleProvider>
  );
}
