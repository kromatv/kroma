import { advance, firstFeed, type Round } from './advance';
import { goRound } from './ask/go-round';
import type { Feed } from './feed';
import type { Watcher } from './services';

/** Where a watcher keeps its feed from one round to the next. */
export interface Keeper {
  read(): Promise<Feed | null>;
  write(feed: Feed): Promise<void>;
}

export const nowSecs = () => Math.floor(Date.now() / 1000);

/** One round: asks every service, and keeps what was learnt. */
export async function watch(
  keeper: Keeper,
  watcher: Watcher,
  look: () => Promise<Round | null> = goRound,
): Promise<void> {
  const round = await look();
  if (!round) {
    return;
  }
  const now = nowSecs();
  const feed = (await keeper.read()) ?? firstFeed(watcher, now);
  await keeper.write(advance(feed, round, now));
}
