import type { KromaClient } from '@kromatv/client';
import { answerWithin } from '#mobile/lib/session/answer-within';
import { serverPage } from './server-page';

const PATIENCE_MS = 3000;

/** Whether the server behind `client` says that `origin` is an address of its
 *  own, the one it has away from home. False when it does not say in time. */
export async function answersAt(
  client: Pick<KromaClient, 'server'>,
  origin: string,
): Promise<boolean> {
  try {
    const { url } = await answerWithin(PATIENCE_MS, (signal) => client.server.address({ signal }));
    return serverPage(url ?? '')?.origin === origin;
  } catch {
    return false;
  }
}
