import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { SmallerUnavailable } from '../prepared';
import type { DownloadEntry } from '../store';
import { runTransfer } from '../transfer';
import type { TransferHooks } from '../transfer-hooks';
import type { TransferOrder } from '../transfer-order';
import type { HeldTitles } from './held.hook';
import { isSmallerQuicker } from './quickest';

/** What the phone knows when it plans a download. `chosen` is what a title is
 * downloaded with as things stand, and `video` answers the codecs of a smaller
 * version the phone may take by itself, null when the viewer chooses each time. */
export interface Planning {
  client: KromaClient;
  chosen: (item: MediaItem, size?: TransferOrder['size']) => TransferOrder;
  holds: (itemId: string) => boolean;
  titles: Pick<HeldTitles, 'keep' | 'forget'>;
  video: () => string[] | null;
}

/** Downloads each title in the version that is on the phone first. */
export class OrderPlanner {
  private readonly given: Planning;

  constructor(given: Planning) {
    this.given = given;
  }

  /** What a queued title is downloaded with when that takes no asking: the phone
   * takes it by itself, or its size is chosen. Null otherwise. */
  settled(item: MediaItem): TransferOrder | null {
    const order = this.given.chosen(item);
    const isOpen = this.given.video() !== null && !order.size && !order.wifiOnly;
    return isOpen ? null : order;
  }

  /** What a queued title is downloaded with, once the server has said what it
   * makes of it. */
  async planned(item: MediaItem): Promise<TransferOrder> {
    const { client, chosen, holds, titles } = this.given;
    const order = chosen(item);
    const small = chosen(item, 'small');
    const video = this.given.video();
    const isQuicker = video !== null && (await isSmallerQuicker(client, small, video));
    if (!isQuicker || !holds(item.id)) {
      return order;
    }
    titles.keep(item, true);
    return small;
  }

  /** Downloads a queued title, as the original when the server cannot make the
   * smaller version after all. */
  async run(item: MediaItem, hooks: TransferHooks): Promise<DownloadEntry> {
    const { client, chosen, titles, video } = this.given;
    const order = this.settled(item) ?? (await this.planned(item));
    try {
      return await runTransfer(client, order, hooks);
    } catch (error) {
      if (!video() || !(error instanceof SmallerUnavailable)) {
        throw error;
      }
      titles.forget(item.id);
      return runTransfer(client, chosen(item), hooks);
    }
  }
}
