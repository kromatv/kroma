import { BROWSING } from './browsing';
import type { Check } from './check';
import { ENTERING } from './entering';
import { FILM_REMOTE, REMOTE } from './remote';
import { TROUBLE } from './trouble';
import { WATCHING } from './watching';

/** How the whole list is tried, in the order a person would go through it. */
export const CHECKS: readonly Check[] = [
  ...ENTERING,
  ...BROWSING,
  REMOTE,
  ...WATCHING,
  FILM_REMOTE,
  ...TROUBLE,
];
