import { homeCardsPath } from '@kromatv/client/media';
import { HOME_LAYOUTS } from './home-layouts';

/** What the home draws first, as the addresses it asks the server for. */
export const homeAsks = (): string[] => [
  `/api${homeCardsPath({ layouts: HOME_LAYOUTS })}`,
  '/api/continue',
];
