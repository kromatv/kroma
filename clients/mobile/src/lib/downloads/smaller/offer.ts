import type { KromaClient } from '@kromatv/client';
import type { SmallDownload } from '@kromatv/client/media';
import { streamingVideoCodecs } from '#mobile/player/caps';
import type { TransferOrder } from '../transfer-order';

const PATIENCE_MS = 2000;

const later = (ms: number) =>
  new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), ms);
  });

/** What the server says of a title's smaller download, or null when there is
 * nothing to choose: this phone's chip does not decode AV1, the server cannot
 * make one or predates them, or it does not answer within two seconds. */
export async function smallerOffer(
  client: KromaClient,
  { item, audio }: TransferOrder,
): Promise<SmallDownload | null> {
  if (!streamingVideoCodecs().includes('av1')) {
    return null;
  }
  const asked = client.media.download
    .small(item.id, { audio: audio ?? undefined })
    .catch(() => null);
  const offer = await Promise.race([asked, later(PATIENCE_MS)]);
  return offer?.offered ? offer : null;
}
