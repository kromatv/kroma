import { beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted<{
  current: { OS: string; isTV?: boolean; constants?: Record<string, string> };
}>(() => ({ current: { OS: 'web' } }));
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    get Platform() {
      return platform.current;
    },
  };
});

import * as vlcPlane from '#tv/shared/playback/vlc-plane';
import { availableEngines, ENGINE_LABEL_KEY, type EnginePref } from './engine-pref';

function fakeStorage(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    _map: m,
  };
}

const tauri = { core: { invoke: () => undefined }, event: { listen: () => undefined } };

beforeEach(() => {
  platform.current = { OS: 'web' };
});

async function fresh(storage: unknown) {
  vi.resetModules();
  vi.stubGlobal('localStorage', storage);
  const { createEnginePref } = await import('./engine-pref');
  const store = createEnginePref();
  return { getEnginePref: store.get, setEnginePref: store.set };
}

describe('getEnginePref / setEnginePref', () => {
  // The preference reads storage until an engine is picked, so each test loads it afresh.
  it('defaults to auto when nothing is stored', async () => {
    const m = await fresh(fakeStorage());
    expect(m.getEnginePref()).toBe('auto');
  });

  it('returns a stored valid preference', async () => {
    const m = await fresh(fakeStorage({ 'kroma:engine': 'avplay' }));
    expect(m.getEnginePref()).toBe('avplay');
  });

  it('ignores an unknown stored value', async () => {
    const m = await fresh(fakeStorage({ 'kroma:engine': 'bogus' }));
    expect(m.getEnginePref()).toBe('auto');
  });

  it('persists the preference', async () => {
    const store = fakeStorage();
    const m = await fresh(store);
    m.setEnginePref('remux');
    expect(store._map.get('kroma:engine')).toBe('remux');
    expect(m.getEnginePref()).toBe('remux');
  });

  it('swallows storage errors on read and write', async () => {
    const m = await fresh({
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(m.getEnginePref()).toBe('auto');
    expect(() => m.setEnginePref('mpv')).not.toThrow();
    expect(m.getEnginePref()).toBe('mpv');
  });

  it('reads a store installed after this module was evaluated', async () => {
    const late = new Map<string, string>();
    const m = await fresh({
      getItem: (k: string) => late.get(k) ?? null,
      setItem: (k: string, v: string) => void late.set(k, v),
    });

    expect(m.getEnginePref()).toBe('auto');
    late.set('kroma:engine', 'vlc');

    expect(m.getEnginePref()).toBe('vlc');
  });

  it('keeps the choice made here over a later store change', async () => {
    const store = fakeStorage();
    const m = await fresh(store);

    m.setEnginePref('remux');
    store._map.set('kroma:engine', 'vlc');

    expect(m.getEnginePref()).toBe('remux');
  });
});

const WITH_MPV = ['mpv', 'webview', 'shaka'];

describe('availableEngines', () => {
  it.each<[string, string, Record<string, unknown>, string[]]>([
    ['avplay on Tizen', '(SMART-TV; Tizen 6.0)', {}, ['avplay', 'shaka']],
    ['webview on webOS', '(Web0S; LG)', {}, ['webview', 'shaka']],
    ['webview on an unknown platform', '(Macintosh)', {}, ['webview', 'shaka']],
    ['mpv on a Linux Tauri shell', '(X11; Linux x86_64) Tauri', { __TAURI__: tauri }, WITH_MPV],
    [
      'mpv on a macOS Tauri shell that flagged libmpv',
      '(Macintosh; Intel Mac OS X) Tauri',
      { __TAURI__: tauri, __KROMA_MPV__: true },
      WITH_MPV,
    ],
    ['no mpv on Tauri Android', '(Linux; Android 12)', { __TAURI__: tauri }, ['webview', 'shaka']],
    ['no shaka on the legacy tier', '(Web0S; LG)', { __KROMA_LEGACY_TIER__: true }, ['webview']],
  ])('offers %s, between auto and the remux', (...[, system, globals, engines]) => {
    vi.stubGlobal('navigator', { userAgent: `Mozilla/5.0 ${system}` });
    Object.entries(globals).forEach(([name, value]) => vi.stubGlobal(name, value));

    expect(availableEngines()).toEqual(['auto', ...engines, 'remux']);
  });

  it('offers only the original file or the remux on a native shell', () => {
    platform.current = { OS: 'ios', isTV: true };
    expect(availableEngines()).toEqual(['auto', 'remux']);
    platform.current = { OS: 'android', isTV: true };
    expect(availableEngines()).toEqual(['auto', 'remux']);
  });

  it('offers VLC on a shell that draws it', () => {
    vi.spyOn(vlcPlane, 'vlcAvailable').mockReturnValue(true);
    expect(availableEngines()).toContain('vlc');
  });

  it('falls back to the browser list where there is no navigator to read', () => {
    vi.stubGlobal('navigator', undefined);
    expect(availableEngines()).toEqual(['auto', 'webview', 'shaka', 'remux']);
  });
});

describe('ENGINE_LABEL_KEY', () => {
  it('maps every engine to its i18n label key', () => {
    const engines: EnginePref[] = ['auto', 'avplay', 'webview', 'shaka', 'remux', 'mpv'];
    for (const e of engines) {
      expect(ENGINE_LABEL_KEY[e]).toBe(`playbackEngine.${e}`);
    }
  });
});

it('keeps blocked-storage selections within their owning television', async () => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => {
      throw new Error('blocked');
    },
  });
  const { createEnginePref } = await import('./engine-pref');
  const a = createEnginePref();
  const b = createEnginePref();
  a.set('remux');
  expect(a.get()).toBe('remux');
  expect(b.get()).toBe('auto');
  b.set('vlc');
  expect(a.get()).toBe('remux');
  expect(b.get()).toBe('vlc');
});
