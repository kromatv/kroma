import { type AheadOptions, askAhead } from './answers-ahead';

const TOKEN = /"token":"([^"\\]+)"/;

/** Asks for each path `asksOf` names as soon as `session`, the answer that opens
 *  it, is here, under the bearer it names. `asksOf` reads the text of that answer. */
export async function askOnceSignedIn(
  session: Promise<Response | null>,
  asksOf: (opened: string) => readonly string[],
  { headers, keptMs }: Pick<AheadOptions, 'headers' | 'keptMs'> = {},
): Promise<void> {
  const answer = (await session)?.clone();
  const opened = (await answer?.text()) ?? '';
  const token = TOKEN.exec(opened)?.[1];
  if (token) {
    const asked = { headers: { ...headers, Authorization: `Bearer ${token}` }, keptMs };
    asksOf(opened).forEach((path) => void askAhead(path, asked));
  }
}
