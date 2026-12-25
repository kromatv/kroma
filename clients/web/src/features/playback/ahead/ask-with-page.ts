import type { KromaClient } from '@kromatv/client';
import { loadSession } from '@kromatv/client/accounts';
import type { ItemId } from '@kromatv/client/media';
import { askOpeningProgress } from '#web/features/playback/stream/opening-progress';
import { openApart } from '#web/shared/lib/connection/apart';

/** Asks where whoever is signed in left `itemId` along with the page that offers
 * it, because the beginning of the film waits for that, and opens the connection
 * the film comes on. */
export function askWithPage(client: KromaClient, itemId: ItemId): void {
  const viewer = loadSession()?.user.id;
  if (viewer) {
    void openApart(client.route.media());
    void askOpeningProgress(client, { itemId, viewer });
  }
}
