import { type KromaClient, KromaApiError, KromaSchemaError } from '@kromatv/client';
import type { SmallDownload } from '@kromatv/client/media';
import { isLanBase } from '@kromatv/core';
import { messageOf } from '#mobile/lib/message-of';
import { TransferInterrupted } from '../transfer-hooks';
import type { TransferOrder } from '../transfer-order';
import { sourceBytes } from './picture';

const TOO_HEAVY = 2;

const isAnswer = (err: unknown) => err instanceof KromaApiError || err instanceof KromaSchemaError;

async function offerFor(client: KromaClient, { item, audio }: TransferOrder, video: string[]) {
  try {
    return await client.media.download.small(item.id, { audio: audio ?? undefined, video });
  } catch (err) {
    if (isAnswer(err)) {
      return null;
    }
    throw new TransferInterrupted(messageOf(err));
  }
}

const weighsMuchLess = (offer: SmallDownload, original: number | null) =>
  Boolean(original && offer.bytes && original >= offer.bytes * TOO_HEAVY);

/** Whether the smaller version of a title is on the phone before the original,
 * for a phone that plays the `video` codecs. It is, where the server makes it
 * while it sends it, except on the server's own network: the original comes
 * faster there than a smaller one is made, and is left only when it weighs twice
 * as much. A server out of reach is a {@link TransferInterrupted}. */
export async function isSmallerQuicker(
  client: KromaClient,
  order: TransferOrder,
  video: string[],
): Promise<boolean> {
  const offer = await offerFor(client, order, video);
  if (!offer?.offered || !offer.now) {
    return false;
  }
  return !isLanBase(client.route.media()) || weighsMuchLess(offer, sourceBytes(order.item));
}
