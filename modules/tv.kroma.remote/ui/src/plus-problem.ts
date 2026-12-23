import type { Problem } from './api.gen';

const REFUSED = 'admin.plusRefused';

/** What to tell an administrator when the licence service did not do what it was asked. */
export const PROBLEM = {
  unsupported: REFUSED,
  unreachable: 'admin.plusUnreachable',
  unknownKey: 'admin.plusUnknownKey',
  alreadyLicensed: 'admin.plusAlreadyLicensed',
  movedTooOften: 'admin.plusMovedTooOften',
  noLicence: REFUSED,
  notOnSale: 'admin.plusNotOnSale',
  notPaidHere: REFUSED,
  tooManyRequests: 'admin.plusTooManyRequests',
  nameInvalid: 'admin.plusNameInvalid',
  nameRefused: 'admin.plusNameRefused',
  nameTaken: 'admin.plusNameTaken',
  renamedTooOften: 'admin.plusRenamedTooOften',
  domainInvalid: 'admin.plusDomainInvalid',
  domainElsewhere: 'admin.plusDomainElsewhere',
  refused: REFUSED,
} as const satisfies Record<Problem, `admin.${string}`>;
