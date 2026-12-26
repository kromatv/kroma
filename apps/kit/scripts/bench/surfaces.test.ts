import { describe, expect, it, vi } from 'vitest';
import type { BenchReport } from '../../src/bench/report';
import { Stand } from './stand';
import { closeSurfaces, type Surface, SURFACES } from './surfaces';

const launch = vi.hoisted(() => vi.fn());

const lanIp = vi.hoisted(() => vi.fn());

const execFile = vi.hoisted(() => vi.fn((...call) => call.at(-1)(null, { stdout: '' })));

vi.mock('node:child_process', () => ({ execFile }));
vi.mock('playwright', () => ({ chromium: { launch } }));
vi.mock('@kromatv/bundler/shell-parts', () => ({ lanIp }));

const REPORT: BenchReport = { yardstick: 1, scenes: [], failed: {} };

function venue() {
  const stand = new Stand([]);
  const measure = vi.spyOn(stand, 'measure').mockResolvedValue(REPORT);
  return { venue: { stand, port: 4100 }, measure };
}

function surface(name: string, among = SURFACES): Surface {
  const found = among.find((one) => one.name === name);
  if (!found) {
    throw new Error(name);
  }
  return found;
}

function fakeBrowser() {
  const page = { goto: vi.fn(), close: vi.fn() };
  const browser = { newPage: vi.fn(async () => page), close: vi.fn() };
  launch.mockResolvedValue(browser);
  return { browser, page };
}

describe('a screen this computer stands in for', () => {
  it('has the size of the device', async () => {
    const { browser, page } = fakeBrowser();
    const { venue: at, measure } = venue();

    const report = await surface('phone').run(at, { build: 1, only: 'card' });
    await closeSurfaces();

    expect(report).toBe(REPORT);
    expect(measure).toHaveBeenCalledWith({ build: 1, only: 'card' });
    expect(browser.newPage).toHaveBeenCalledWith({ viewport: { width: 390, height: 844 } });
    expect(page.goto).toHaveBeenCalledWith('http://localhost:4100/');
    expect(page.close).toHaveBeenCalled();
    expect(browser.close).toHaveBeenCalled();
  });
});

describe('the browser of a device', () => {
  it.each([
    ['192.168.1.20', 'http://192.168.1.20:4100/'],
    [undefined, 'http://localhost:4100/'],
  ])('is told where to go once, and then waited for (at %s)', async (ip, address) => {
    vi.resetModules();
    lanIp.mockReturnValue(ip);
    const { SURFACES: fresh } = await import('./surfaces');
    const say = vi.spyOn(console, 'error').mockReturnValue();
    const { venue: at, measure } = venue();

    await surface('browser', fresh).run(at, { build: 0, only: '' });
    await surface('browser', fresh).run(at, { build: 1, only: '' });

    expect(say).toHaveBeenCalledOnce();
    expect(say.mock.calls[0]?.[0]).toContain(address);
    expect(measure).toHaveBeenCalledTimes(2);
  });
});

describe('the app on Android', () => {
  it('is opened by a link that names where its report goes', async () => {
    const { venue: at, measure } = venue();

    await surface('android').run(at, { build: 0, only: 'card,row' });

    const [forward, open] = execFile.mock.calls;
    expect(measure).toHaveBeenCalledWith({ build: 0, only: 'card,row' });
    expect(forward?.[1]).toEqual(['reverse', 'tcp:4100', 'tcp:4100']);
    expect(open?.[1]?.[1]).toContain(
      "'kroma-kit://bench?to=http%3A%2F%2Flocalhost%3A4100%2Freport&only=card%2Crow' tv.kroma.kit",
    );
  });
});
