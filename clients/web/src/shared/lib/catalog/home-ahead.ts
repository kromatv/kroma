import { homeCardsPath } from '@kromatv/client/media';
import { withShapes } from '@kromatv/core';
import { HOME_LAYOUTS } from '#web/shared/lib/catalog/home-layouts';
import { askAhead } from '#web/shared/lib/connection/answers-ahead';

const TOKEN = /"token":"([^"\\]+)"/;
const NEW_LAYOUTS = /"newLayouts":true/;

/** Asks for what the home draws as soon as `session`, the answer that opens it,
 *  is here, in the language of `headers`. */
export async function askHomeAhead(
  session: Promise<Response | null>,
  headers?: Record<string, string>,
): Promise<void> {
  const answer = (await session)?.clone();
  const opened = (await answer?.text()) ?? '';
  const token = TOKEN.exec(opened)?.[1];
  if (token) {
    const layouts = NEW_LAYOUTS.test(opened) ? withShapes(HOME_LAYOUTS) : HOME_LAYOUTS;
    const asked = { headers: { ...headers, Authorization: `Bearer ${token}` } };
    void askAhead(`/api${homeCardsPath({ layouts })}`, asked);
    void askAhead('/api/continue', asked);
  }
}
