import type { Permission } from '@kromatv/client/accounts';
import { PERMISSIONS } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';

type Right = (typeof PERMISSIONS)[number];

function among(names: readonly string[]): Right[] {
  return PERMISSIONS.filter((right) => names.includes(right.key));
}

/** The rights `names` holds, in the order KROMA lists them. */
export function rightsIn(names: readonly string[]): Permission[] {
  return among(names).map((right) => right.key);
}

/** What an account with `rights` may do, on one line. */
export function rightsLine(rights: readonly Permission[], t: Translate): string {
  return among(rights)
    .map((right) => t(right.labelKey))
    .join(' · ');
}
