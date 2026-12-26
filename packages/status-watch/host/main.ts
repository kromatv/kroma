import { setInterval } from 'node:timers/promises';
import { logFailure } from '@kromatv/relay-grant';
import { askOnce, goRound } from '../src/ask/go-round';
import { serveFeed } from '../src/serve-feed';
import { watch } from '../src/watch';
import { fileKeeper } from './file-keeper';

const ROUND_MS = 60_000;

const keeper = fileKeeper(process.env.KROMA_STATUS_FEED ?? 'feed.json');

Bun.serve({
  hostname: process.env.KROMA_STATUS_HOST ?? '127.0.0.1',
  port: Number(process.env.KROMA_STATUS_PORT ?? 14_051),
  fetch: (request) => serveFeed(request, keeper),
});

const round = async () => {
  try {
    await watch(keeper, 'host', () => goRound(askOnce));
  } catch (error_) {
    logFailure('status.round', error_);
  }
};

await round();
for await (const _ of setInterval(ROUND_MS)) {
  await round();
}
