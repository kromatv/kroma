import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORKING_TREE } from '../bench/builds';
import { openBrowser } from '../bench/surfaces';
import { devLoop } from './dev-loop';
import { startDevServer } from './dev-server';
import { EDITS } from './edits';

vi.mock('./dev-server', () => ({ startDevServer: vi.fn() }));
vi.mock('../bench/surfaces', () => ({ openBrowser: vi.fn() }));

const close = vi.fn();

let repo: string;

const sources = () => EDITS.map(({ file }) => readFileSync(join(repo, file), 'utf8'));

function pageThat(shows: (looks: (wanted: object) => boolean, wanted: object) => Promise<void>) {
  const page = {
    setDefaultTimeout: vi.fn(),
    goto: vi.fn(),
    reload: vi.fn(),
    click: vi.fn(),
    close: vi.fn(),
    on: vi.fn(),
    removeAllListeners: vi.fn(),
    waitForSelector: vi.fn(async (_selector: string): Promise<object> => ({})),
    waitForTimeout: vi.fn(),
    waitForFunction: vi.fn(shows),
  };
  vi.mocked(openBrowser).mockResolvedValue(Object({ newPage: async () => page }));
  return page;
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'kroma-dev-loop-'));
  for (const { file } of EDITS) {
    cpSync(join(WORKING_TREE.repo, file), join(repo, file), { recursive: true });
  }
  vi.mocked(startDevServer).mockResolvedValue({ address: 'http://localhost:3000/', close });
  close.mockClear();
});

afterEach(() => rmSync(repo, { recursive: true }));

describe('devLoop', () => {
  it('opens the page, saves each file five times and puts it back', async () => {
    const before = sources();
    const written: string[][] = [];
    const page = pageThat(async () => {
      written.push(sources());
    });

    const { saves } = await devLoop(repo);

    expect(page.goto).toHaveBeenCalledWith('http://localhost:3000/', { waitUntil: 'commit' });
    expect(saves.map(({ what }) => what)).toEqual(EDITS.map(({ what }) => what));
    expect(saves.every(({ took, reloads }) => took !== null && reloads === 0)).toBe(true);
    expect(written).toHaveLength(18);
    expect(written[0]?.[0]).toContain('const CONTENT_GAP = 21;');
    expect(sources()).toEqual(before);
    expect(close).toHaveBeenCalledOnce();
  });

  it('has shown a save once an element is drawn with the value it wrote', async () => {
    const seen: boolean[] = [];
    vi.stubGlobal('document', { querySelectorAll: () => [{}] });
    vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => ' 21PX ' }));
    pageThat(async (looks, wanted) => {
      seen.push(looks(wanted));
    });

    await devLoop(repo);

    expect(seen.slice(0, 2)).toEqual([true, false]);
  });

  it('counts the reloads, and gives up on a page that never shows a save', async () => {
    const page = pageThat(() => Promise.reject(new Error('timeout')));
    page.on.mockImplementation((_, loaded) => loaded());

    const { saves } = await devLoop(repo);

    expect(saves[0]).toEqual({ what: 'a style of the kit', took: null, reloads: 1 });
  });

  it('asks for a server when the page has no sign-in form', async () => {
    const page = pageThat(async () => {});
    page.waitForSelector.mockImplementation(async (selector) =>
      selector === 'form' ? Promise.reject(new Error('timeout')) : {},
    );

    await expect(devLoop(repo)).rejects.toThrow('KROMA_SERVER_URL');

    expect(close).toHaveBeenCalledOnce();
  });

  it('asks for new edits when a file no longer says what it replaces', async () => {
    pageThat(async () => {});
    writeFileSync(join(repo, EDITS[0]?.file ?? ''), 'export {};');

    await expect(devLoop(repo)).rejects.toThrow('update build-bench/edits.ts');

    expect(close).toHaveBeenCalledOnce();
  });
});
