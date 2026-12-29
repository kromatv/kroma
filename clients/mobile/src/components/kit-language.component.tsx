import { I18nProvider, TimeFormatProvider } from '@kromatv/ui';
import type { ReactNode } from 'react';
import { useI18n } from '#mobile/lib/i18n';
import { usePhoneTimeFormat } from '#mobile/lib/phone-time-format.hook';
import { useSession } from '#mobile/lib/session';

/** Gives the kit the language of the app and the clock of the account, the
 *  phone's own while the account names none. */
export function KitLanguage({ children }: Readonly<{ children: ReactNode }>) {
  const { user } = useSession();
  return (
    <I18nProvider locale={useI18n().locale}>
      <TimeFormatProvider account={user?.timeFormat} device={usePhoneTimeFormat()}>
        {children}
      </TimeFormatProvider>
    </I18nProvider>
  );
}
