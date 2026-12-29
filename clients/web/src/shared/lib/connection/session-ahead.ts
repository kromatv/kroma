import { type AheadOptions, askAhead } from './answers-ahead';

const TOKEN = /"token":"([^"\\]+)"/;

/** Asks for each of `paths` as soon as `session`, the answer that opens it, is
 *  here, under the bearer it names. */
export async function askOnceSignedIn(
  session: Promise<Response | null>,
  paths: readonly string[],
  { headers, keptMs }: Pick<AheadOptions, 'headers' | 'keptMs'> = {},
): Promise<void> {
  const answer = (await session)?.clone();
  const token = answer && TOKEN.exec(await answer.text())?.[1];
  if (token) {
    const asked = { headers: { ...headers, Authorization: `Bearer ${token}` }, keptMs };
    paths.forEach((path) => void askAhead(path, asked));
  }
}
