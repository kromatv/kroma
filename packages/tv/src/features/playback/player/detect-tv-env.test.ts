import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectTvEnv, joinsHlsNearItsEnd } from './detect-tv-env';

const TAURI = { core: { invoke: vi.fn() }, event: { listen: vi.fn() } };

const lgWith = (chrome: string) =>
  `Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 ${chrome} Safari/537.36 WebAppManager`;

function on(userAgent: string, globals: Record<string, unknown> = {}) {
  vi.stubGlobal('navigator', { userAgent });
  for (const [name, value] of Object.entries(globals)) {
    vi.stubGlobal(name, value);
  }
  return detectTvEnv();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('where the player runs', () => {
  it('is the desktop where the shell runs mpv', () => {
    const env = on('Mozilla/5.0 (X11; Linux x86_64)', { __TAURI__: TAURI });

    expect(env).toEqual({ platform: 'desktop', safari: false });
  });

  it('is Safari in the desktop shell of a Mac without mpv', () => {
    const env = on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', { __TAURI__: TAURI });

    expect(env).toEqual({ platform: 'web', safari: true });
  });

  it('is a Samsung television anywhere else, a Mac browser included', () => {
    const tizen = { platform: 'tizen', safari: false, nativeHls: false };

    expect(on('Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0) Chrome/94.0')).toEqual(tizen);
    expect(on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toEqual(tizen);
  });

  it('is a Samsung television where there is no browser to ask', () => {
    vi.stubGlobal('navigator', undefined);

    expect(detectTvEnv().platform).toBe('tizen');
  });

  it.each([
    ['Chrome/53.0', true],
    ['Chrome/98.0', true],
    ['Chrome/99.0', false],
    ['Version/9.0', false],
  ])('is an LG television, on %s playing the master itself: %s', (chrome, nativeHls) => {
    expect(on(lgWith(chrome))).toEqual({ platform: 'webos', safari: false, nativeHls });
  });

  it('is an LG television where only its own global says so', () => {
    expect(on('Mozilla/5.0 Chrome/120.0', { webOS: {} }).platform).toBe('webos');
  });
});

describe('an HLS stack of its own that joins a stream near its end', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/142.0.0.0 Safari/537.36', true],
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0', true],
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/141.0.0.0 Safari/537.36', false],
    ['Mozilla/5.0 (Macintosh) Version/26.0 Safari/605.1.15', false],
  ])('%s: %s', (userAgent, joinsLate) => {
    expect(joinsHlsNearItsEnd(userAgent)).toBe(joinsLate);
  });
});
