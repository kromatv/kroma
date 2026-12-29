import { homeCardsPath } from '@kromatv/client/media';
import { withShapes } from '@kromatv/core';
import { HOME_LAYOUTS } from './home-layouts';

const NEW_LAYOUTS = /"newLayouts":true/;

/** What the home draws first, as the addresses it asks the server for, for the
 *  account that `opened`, the text of the answer that opens the session, names. */
export function homeAsks(opened: string): string[] {
  const layouts = NEW_LAYOUTS.test(opened) ? withShapes(HOME_LAYOUTS) : HOME_LAYOUTS;
  return [`/api${homeCardsPath({ layouts })}`, '/api/continue'];
}
