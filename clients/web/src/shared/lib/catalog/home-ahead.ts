import { homeCardsPath } from '@kromatv/client/media';
import { HOME_LAYOUTS } from '#web/shared/lib/catalog/home-layouts';
import { askAhead } from '#web/shared/lib/connection/answers-ahead';

const TOKEN = /"token":"([^"\\]+)"/;

/** Asks for what the home draws as soon as `session`, the answer that opens it,
 *  is here, in the language of `headers`. */
export async function askHomeAhead(
  session: Promise<Response | null>,
  headers?: Record<string, string>,
): Promise<void> {
  const answer = (await session)?.clone();
  const token = answer && TOKEN.exec(await answer.text())?.[1];
  if (token) {
    const asked = { headers: { ...headers, Authorization: `Bearer ${token}` } };
    void askAhead(`/api${homeCardsPath({ layouts: HOME_LAYOUTS })}`, asked);
    void askAhead('/api/continue', asked);
  }
}
