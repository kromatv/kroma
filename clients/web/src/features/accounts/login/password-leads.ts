import type { SignInLayout } from '@kromatv/core';

/** Whether the password form carries the main action: the server lists it
 * first, or nothing else is there to press. */
export function passwordLeads({ lead, presses }: SignInLayout): boolean {
  return lead === 'password' || presses.length === 0;
}
