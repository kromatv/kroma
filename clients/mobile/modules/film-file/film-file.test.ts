import { beforeEach, describe, expect, it, vi } from 'vitest';

const HEAT = 'file:///docs/Heat.kmov';

const native = {
  video: vi.fn(() => 'file:///tmp/film-file/Heat.mp4'),
  forget: vi.fn(),
  cut: vi.fn(() => Promise.resolve()),
};

const env: { native: typeof native | null } = vi.hoisted(() => ({ native: null }));

vi.mock('expo', () => ({ requireOptionalNativeModule: () => env.native }));

async function load() {
  vi.resetModules();
  return import('./film-file.ts');
}

beforeEach(() => {
  env.native = native;
});

describe('the .kmov a film is kept in', () => {
  it('is played by the name the native half gives it', async () => {
    const { keepsFilmFiles, videoAt } = await load();

    expect(keepsFilmFiles).toBe(true);
    expect(videoAt(HEAT)).toBe('file:///tmp/film-file/Heat.mp4');
    expect(native.video).toHaveBeenCalledExactlyOnceWith(HEAT);
  });

  it('loses that name when asked to', async () => {
    const { forgetVideo } = await load();

    forgetVideo(HEAT);

    expect(native.forget).toHaveBeenCalledExactlyOnceWith(HEAT);
  });

  it('is cut by the native half', async () => {
    const { cutFile } = await load();

    await cutFile(HEAT, 12);

    expect(native.cut).toHaveBeenCalledExactlyOnceWith(HEAT, 12);
  });

  it('is unknown to a build without the native half', async () => {
    env.native = null;

    const { keepsFilmFiles, videoAt, forgetVideo, cutFile } = await load();

    expect(keepsFilmFiles).toBe(false);
    expect(videoAt(HEAT)).toBe(HEAT);
    expect(() => forgetVideo(HEAT)).not.toThrow();
    await expect(cutFile(HEAT, 12)).resolves.toBeUndefined();
  });
});
