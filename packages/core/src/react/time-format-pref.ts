import { TimeFormat } from '@kromatv/client/accounts';
import type { MessageKey } from '@kromatv/i18n';

/** What a picker of the time format offers: a clock, or `auto`, where each device decides. */
export const TIME_FORMAT_CHOICES = ['auto', ...TimeFormat.options] as const;

export type TimeFormatChoice = (typeof TIME_FORMAT_CHOICES)[number];

/** How each choice reads, the clocks with an example. */
export const TIME_FORMAT_LABEL: Readonly<Record<TimeFormatChoice, MessageKey>> = {
  auto: 'timeFormat.auto',
  '12h': 'timeFormat.twelveHour',
  '24h': 'timeFormat.twentyFourHour',
};

export interface TimeFormatPatch {
  timeFormat: TimeFormat | null;
}

/** What the host app provides: its session's user, its local update, and the account PATCH. */
export interface TimeFormatHost {
  user: Partial<TimeFormatPatch> | null | undefined;
  updateUser: (patch: TimeFormatPatch) => void;
  updateAccount: (patch: TimeFormatPatch) => Promise<unknown>;
}

export interface TimeFormatPref {
  value: TimeFormatChoice;
  /** Applies at once, and goes back to `value` when the account refuses. */
  choose: (choice: string) => Promise<void>;
}

/** The clock the account reads, and the way to pick another. */
export function timeFormatPref({
  user,
  updateUser,
  updateAccount,
}: TimeFormatHost): TimeFormatPref {
  const kept = user?.timeFormat ?? null;
  const choose = async (choice: string) => {
    const timeFormat = TimeFormat.safeParse(choice).data ?? null;
    updateUser({ timeFormat });
    try {
      await updateAccount({ timeFormat });
    } catch (error) {
      updateUser({ timeFormat: kept });
      throw error;
    }
  };
  return { value: kept ?? 'auto', choose };
}
