import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../project';

const H = vi.hoisted(() => ({
  register: vi.fn(async () => true),
  drop: vi.fn(async () => undefined),
  close: vi.fn(async () => undefined),
  serve: vi.fn(),
}));

vi.mock('../dev-entry', () => ({ registerDevEntry: H.register, dropDevEntry: H.drop }));
vi.mock('../fe/dev-server', () => ({ serveUi: H.serve }));

import { HotUi } from './dev-hot';

const project: Project = {
  dir: '/modules/tv.acme.notes',
  manifest: { id: 'tv.acme.notes', name: 'Notes', version: '0.1.0' },
  server: null,
  ui: { dir: '/modules/tv.acme.notes/ui', entry: '/modules/tv.acme.notes/ui/src/module.tsx' },
};
const server = { url: 'http://localhost:4040', token: 'tok' };
const ENTRY = 'http://127.0.0.1:5199/src/module.tsx';
const at = (rel: string) => join(project.dir, rel);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  H.serve.mockResolvedValue({ entry: ENTRY, close: H.close });
  H.register.mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
});

async function started(): Promise<HotUi> {
  const hot = await HotUi.start(project, server);
  if (!hot) {
    throw new Error('expected a hot UI');
  }
  return hot;
}

describe('HotUi', () => {
  it('starts nothing for a module without a frontend', async () => {
    H.serve.mockResolvedValue(null);

    await expect(HotUi.start({ ...project, ui: null }, server)).resolves.toBeNull();
  });

  it('takes the saves under ui/ once the server loads the UI from it', async () => {
    const hot = await started();
    expect(hot.takes(at('ui/src/page.tsx'))).toBe(false);

    await hot.keep();

    expect(H.register).toHaveBeenCalledWith(server, 'tv.acme.notes', ENTRY);
    expect(hot.takes(at('ui/src/page.tsx'))).toBe(true);
    expect(hot.takes(at('locales/en.json'))).toBe(false);
    expect(hot.takes(at('server/src/lib.rs'))).toBe(false);
  });

  it('leaves every save to the dev loop on a server that does not take it', async () => {
    H.register.mockResolvedValue(false);
    const hot = await started();

    await hot.keep();

    expect(hot.takes(at('ui/src/page.tsx'))).toBe(false);
  });

  it('registers again every ten seconds, and picks up a server that starts taking it', async () => {
    H.register.mockResolvedValueOnce(false);
    const hot = await started();
    await hot.keep();

    await vi.advanceTimersByTimeAsync(10_000);

    expect(H.register).toHaveBeenCalledTimes(2);
    expect(hot.takes(at('ui/src/page.tsx'))).toBe(true);
  });

  it('says so when a server that took the UI stops taking it', async () => {
    const hot = await started();
    await hot.keep();
    H.register.mockResolvedValue(false);

    await vi.advanceTimersByTimeAsync(10_000);

    expect(hot.takes(at('ui/src/page.tsx'))).toBe(false);
    expect(String(vi.mocked(console.log).mock.calls.at(-1)?.[0])).toContain('stopped taking');
  });

  it('hands the page back on stop and says whether saves went uninstalled', async () => {
    const hot = await started();
    await hot.keep();
    hot.takes(at('ui/src/page.tsx'));

    const dirty = await hot.stop();

    expect(dirty).toBe(true);
    expect(H.drop).toHaveBeenCalledWith(server, 'tv.acme.notes');
    expect(H.close).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(H.register).toHaveBeenCalledOnce();
  });

  it('has nothing to hand back when the server never took it', async () => {
    H.register.mockResolvedValue(false);
    const hot = await started();
    await hot.keep();

    await expect(hot.stop()).resolves.toBe(false);
    expect(H.drop).not.toHaveBeenCalled();
  });
});
