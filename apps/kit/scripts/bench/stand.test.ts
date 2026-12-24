import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stand } from './stand';

const REPORT = { yardstick: 1, scenes: [{ id: 'card', mount: 20, update: 4 }], failed: {} };

let dir: string;
let stand: Stand;
let origin: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-stand-'));
  mkdirSync(join(dir, 'after/assets'), { recursive: true });
  writeFileSync(join(dir, 'after/bench.html'), '<title>after</title>');
  writeFileSync(join(dir, 'after/assets/bench.wasm'), 'bytes');
});

afterAll(() => rmSync(dir, { recursive: true }));

beforeEach(async () => {
  stand = new Stand([join(dir, 'before'), join(dir, 'after')]);
  origin = `http://localhost:${await stand.open()}`;
});

afterEach(() => stand.close());

const send = (body: string) => fetch(`${origin}/report`, { method: 'POST', body });

describe('the start address', () => {
  it('leads to the build being measured', async () => {
    void stand.measure({ build: 1, only: 'card,row' });

    const page = await fetch(origin);

    expect(new URL(page.url).pathname).toBe('/1/bench.html');
    expect(new URL(page.url).searchParams.get('only')).toBe('card,row');
    expect(await page.text()).toBe('<title>after</title>');
  });

  it('holds a page that came early until there is something to measure', async () => {
    const early = fetch(origin);
    await vi.waitFor(async () => {
      expect(await fetch(`${origin}/1/bench.html`)).toHaveProperty('ok', true);
    });

    void stand.measure({ build: 1, only: '' });

    expect((await early).url).toBe(`${origin}/1/bench.html?only=`);
  });
});

describe('a build', () => {
  it('is served as its own origin, for a clock that reads microseconds', async () => {
    const page = await fetch(`${origin}/1/bench.html`);

    expect(page.headers.get('content-type')).toBe('text/html');
    expect(page.headers.get('cross-origin-opener-policy')).toBe('same-origin');
    expect(page.headers.get('cross-origin-embedder-policy')).toBe('require-corp');
  });

  it('is served as bytes when nothing says what a file is', async () => {
    const file = await fetch(`${origin}/1/assets/bench.wasm`);

    expect(file.headers.get('content-type')).toBe('application/octet-stream');
  });

  it.each(['/1/gone.js', '/1/assets', '/7/package.json'])('has nothing at %s', async (path) => {
    expect(await fetch(origin + path)).toHaveProperty('status', 404);
  });
});

describe('a report', () => {
  it('ends the measurement', async () => {
    const measured = stand.measure({ build: 1, only: '' });

    const answer = await send(JSON.stringify(REPORT));

    expect(answer.status).toBe(204);
    expect(await measured).toEqual(REPORT);
  });

  it.each(['not json', '{"scenes":3}', 'x'.repeat(1_000_001)])(
    'is refused when it cannot be read (%.12s)',
    async (body) => {
      expect(await send(body)).toHaveProperty('status', 400);
    },
  );

  it('is not waited for more than five minutes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const measured = stand.measure({ build: 1, only: '' });

    vi.advanceTimersByTime(300_000);

    await expect(measured).rejects.toThrow('no report came back');
  });
});
