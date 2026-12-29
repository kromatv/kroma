import type { TimeFormat } from '@kromatv/client/accounts';
import type { Locale } from '@kromatv/i18n';
import { createContext, type ReactNode, useContext } from 'react';
import { useLocaleDefault } from './i18n';

const TimeFormatContext = createContext<TimeFormat | null>(null);

export interface TimeFormatProviderProps {
  /** What the signed-in account chose, `null` while it leaves it to the device. */
  account: TimeFormat | null | undefined;
  /** What the device says, `null` where the language on screen decides. */
  device: TimeFormat | null;
  children: ReactNode;
}

/** The clock every time of day below is written on. */
export function TimeFormatProvider({
  account,
  device,
  children,
}: Readonly<TimeFormatProviderProps>) {
  return <TimeFormatContext value={account ?? device}>{children}</TimeFormatContext>;
}

/** The language and the clock a time of day on screen is written in. */
export function useTimeReader(): { locale: Locale; timeFormat: TimeFormat | null } {
  return { locale: useLocaleDefault(), timeFormat: useContext(TimeFormatContext) };
}
