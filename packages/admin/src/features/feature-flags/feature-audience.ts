import type { FlagAudience } from '@kromatv/client/flags';

/** The audiences a menu gives with one press. */
const WHOLE = {
  everyone: { to: 'everyone' },
  admins: { to: 'admins' },
  nobody: { to: 'nobody' },
} as const;

/** The entry that opens the list of people, and is never what a feature is on. */
export const CHOOSE = 'choose';

/** The audience a menu's entry stands for, or null for one that asks more. */
export function audienceOf(entry: string): FlagAudience | null {
  return Object.values(WHOLE).find(({ to }) => to === entry) ?? null;
}

/** The people an audience names, and nobody for one that names none. */
export function peopleOf(audience: FlagAudience): readonly string[] {
  return audience.to === 'accounts' ? audience.accounts : [];
}
