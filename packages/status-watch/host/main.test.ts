import { mkdtemp } from 'node:fs/promises';
import { setInterval } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Round } from '../src/advance';
import { goRound } from '../src/ask/go-round';
import { SERVICES } from '../src/services';

vi.mock('../src/ask/go-round', () => ({ askOnce: vi.fn(), goRound: vi.fn() }));
vi.mock('node:timers/promises', () => ({ setInterval: vi.fn() }));

interface Served {
  hostname: string;
  port: number;
  fetch: (request: Request) => Promise<Response>;
}

const ALL_WELL: Round = new Map(SERVICES.map(({ id }) => [id, null]));

const serve = vi.fn<(served: Served) => void>();

async function feed() {
  const { fetch } = serve.mock.lastCall?.[0] ?? expect.unreachable('nothing is served');
  return fetch(new Request('http://status.test/feed.json'));
}

function waitsFor(rounds: number) {
  vi.mocked(setInterval).mockImplementation(async function* minutes() {
    yield* Array.from({ length: rounds });
  });
}

beforeEach(async () => {
  vi.resetModules();
  serve.mockReset();
  vi.stubGlobal('Bun', { serve });
  vi.stubEnv(
    'KROMA_STATUS_FEED',
    join(await mkdtemp(join(tmpdir(), 'kroma-status-')), 'feed.json'),
  );
  vi.mocked(goRound).mockReset().mockResolvedValue(ALL_WELL);
  waitsFor(0);
});

describe('the watcher on a server of its own', () => {
  it('looks at every service before it waits a minute, and serves what it saw', async () => {
    const seen: number[] = [];
    vi.mocked(setInterval).mockImplementation(async function* minutes(pause = 0) {
      seen.push(vi.mocked(goRound).mock.calls.length, pause);
      yield* [];
    });

    await import('./main');

    const answer = await feed();
    expect(seen).toEqual([1, 60_000]);
    expect(await answer.json()).toMatchObject({ watcher: 'host' });
  });

  it.each([
    ['the usual address', {}, ['127.0.0.1', 14_051]],
    [
      'the address it is given',
      { KROMA_STATUS_HOST: '0.0.0.0', KROMA_STATUS_PORT: '8080' },
      ['0.0.0.0', 8080],
    ],
  ])('answers at %s', async (_, settings, address) => {
    for (const [name, value] of Object.entries(settings)) {
      vi.stubEnv(name, value);
    }

    await import('./main');

    const [served] = serve.mock.lastCall ?? [];
    expect([served?.hostname, served?.port]).toEqual(address);
  });

  it('has nothing to show while it is cut off from every service', async () => {
    vi.stubEnv('KROMA_STATUS_FEED', undefined);
    vi.mocked(goRound).mockResolvedValue(null);

    await import('./main');

    expect((await feed()).status).toBe(503);
  });

  it('writes down a round that failed, and goes on with the next', async () => {
    const logged = vi.spyOn(console, 'error').mockReturnValue();
    vi.mocked(goRound).mockRejectedValueOnce(new Error('no memory left'));
    waitsFor(2);

    await import('./main');

    expect(logged.mock.calls).toEqual([
      ['{"event":"status.round","message":"Error: no memory left"}'],
    ]);
    expect(goRound).toHaveBeenCalledTimes(3);
    expect((await feed()).status).toBe(200);
  });
});
