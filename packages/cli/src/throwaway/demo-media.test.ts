import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoMediaCache, demoMediaVolume, shareDemoMedia } from './demo-media';

const made: string[] = [];

const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-demo-media-'));
  made.push(dir);
  return { data: join(dir, 'data'), cache: join(dir, 'cache', 'demo-media'), dir };
};

afterEach(() => {
  for (const dir of made.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('demoMediaCache', () => {
  it('lives under XDG_CACHE_HOME when it is set', () => {
    expect(demoMediaCache({ XDG_CACHE_HOME: '/xdg' })).toBe('/xdg/kroma/demo-media');
  });

  it('falls back to ~/.cache', () => {
    expect(demoMediaCache({ XDG_CACHE_HOME: ' ' })).toBe(
      join(homedir(), '.cache', 'kroma', 'demo-media'),
    );
  });
});

describe('shareDemoMedia', () => {
  it('lets a video the server writes outlive its data folder', () => {
    const { data, cache } = scratch();
    mkdirSync(data);

    shareDemoMedia(data, cache);
    writeFileSync(join(data, 'demo-media', 'film.mkv'), 'frames');
    rmSync(data, { recursive: true, force: true });

    expect(readFileSync(join(cache, 'film.mkv'), 'utf8')).toBe('frames');
  });

  it('hands the next server the videos already written', () => {
    const { data, cache } = scratch();
    mkdirSync(cache, { recursive: true });
    writeFileSync(join(cache, 'film.mkv'), 'frames');
    mkdirSync(data);

    shareDemoMedia(data, cache);

    expect(readFileSync(join(data, 'demo-media', 'film.mkv'), 'utf8')).toBe('frames');
  });

  it('stays quiet when the cache already holds the videos', () => {
    const { data, cache } = scratch();
    mkdirSync(cache, { recursive: true });
    writeFileSync(join(cache, 'film.mkv'), 'frames');
    mkdirSync(data);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    shareDemoMedia(data, cache);

    expect(log).not.toHaveBeenCalled();
  });

  it('leaves the server its own folder when the link cannot be made', () => {
    const { dir, cache } = scratch();
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    shareDemoMedia(join(dir, 'missing'), cache);

    expect(existsSync(join(dir, 'missing', 'demo-media'))).toBe(false);
    expect(log).toHaveBeenCalledWith('writing its demo videos takes up to half a minute');
  });
});

describe('demoMediaVolume', () => {
  it('mounts the cache over the container demo folder', () => {
    const { cache } = scratch();

    expect(demoMediaVolume(cache)).toEqual(['--volume', `${cache}:/data/demo-media`]);
    expect(existsSync(cache)).toBe(true);
  });

  it('mounts nothing when the cache cannot be made', () => {
    const { dir } = scratch();
    writeFileSync(join(dir, 'file'), '');

    expect(demoMediaVolume(join(dir, 'file', 'demo-media'))).toEqual([]);
  });
});
