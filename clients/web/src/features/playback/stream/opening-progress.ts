import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { ItemId, ProgressEntry } from '@kromatv/client/media';

interface Viewing {
  itemId: ItemId;
  viewer: UserId;
}

interface Asked extends Viewing {
  answer: Promise<ProgressEntry | null>;
}

const asked = new WeakMap<KromaClient, Asked>();

/** Asks where `viewer` left a title while the page that plays it is still on its
 * way, for `openingProgress` to pick up. */
export function askOpeningProgress(client: KromaClient, viewing: Viewing): void {
  const answer = client.playback.itemProgress(viewing.itemId);
  answer.catch(() => undefined);
  asked.set(client, { ...viewing, answer });
}

/** Where the viewer left a title: the answer already asked for, which serves one
 * opening, or else a new one. */
export function openingProgress(
  client: KromaClient,
  { itemId, viewer }: Viewing,
): Promise<ProgressEntry | null> {
  const early = asked.get(client);
  if (early?.itemId !== itemId || early.viewer !== viewer) {
    return client.playback.itemProgress(itemId);
  }
  return early.answer.finally(() => {
    if (asked.get(client) === early) {
      asked.delete(client);
    }
  });
}
