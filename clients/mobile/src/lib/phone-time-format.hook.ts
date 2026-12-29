import type { TimeFormat } from '@kromatv/client/accounts';
import { useCalendars } from 'expo-localization';

/** The clock set in the phone's own settings, `null` where it does not say. */
export function usePhoneTimeFormat(): TimeFormat | null {
  const [{ uses24hourClock }] = useCalendars();
  if (uses24hourClock === null) {
    return null;
  }
  return uses24hourClock ? '24h' : '12h';
}
