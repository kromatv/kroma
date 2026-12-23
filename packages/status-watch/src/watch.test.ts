import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { firstFeed } from './advance';
import { goRound } from './ask/go-round';
import { SERVICES } from './services';
import { memoryKeeper } from './test-support';
import { watch } from './watch';

const NOW = 1_800_000_000;
const well = () => goRound(() => Promise.resolve(null));

beforeEach(() => {
  vi.useFakeTimers({ now: NOW * 1000 + 900, toFake: ['Date'] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('one round', () => {
  it('starts a feed the first time', async () => {
    const keeper = memoryKeeper();

    await watch(keeper, 'host', well);

    expect(keeper.held()).toMatchObject({ watcher: 'host', checkedAt: NOW, pauses: [] });
    expect(Object.keys(keeper.held()?.services ?? {})).toEqual(SERVICES.map(({ id }) => id));
  });

  it('keeps nothing of a round in which nobody answered', async () => {
    const keeper = memoryKeeper();

    await watch(keeper, 'host', () => Promise.resolve(null));

    expect(keeper.held()).toBeNull();
  });

  it('goes on with the feed it finds', async () => {
    const keeper = memoryKeeper({ ...firstFeed('edge', NOW - 60), services: { site: NOW - 600 } });

    await watch(keeper, 'edge', well);

    expect(keeper.held()?.services).toMatchObject({ site: NOW - 600, relay: NOW });
  });
});
