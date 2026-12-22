import { holdLast } from '#ui/lib/stack/hold-last';

const closes: (() => void)[] = [];

/** Puts `close` above every open modal's, and returns what takes it out. */
export function holdModalClose(close: () => void): () => void {
  return holdLast(closes, close);
}

/** Asks the newest open `Modal` to close through its `onRequestClose`, as a
 *  browser's Escape and Android's Back do. For a shell that hears an Escape
 *  the platform hands to no modal: React Native on iOS. A modal without
 *  `onRequestClose` stays, and still keeps the press from the ones under it.
 *  `false` when no modal was open. */
export function closeNewestModal(): boolean {
  const close = closes.at(-1);
  close?.();
  return close !== undefined;
}
