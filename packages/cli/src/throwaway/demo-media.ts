import { mkdirSync, readdirSync, symlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** Where throwaway servers keep their demo videos between runs:
 *  `$XDG_CACHE_HOME/kroma/demo-media`, else `~/.cache/kroma/demo-media`. */
export function demoMediaCache(env: NodeJS.ProcessEnv = process.env): string {
  const base = env.XDG_CACHE_HOME?.trim() || join(homedir(), '.cache');
  return join(base, 'kroma', 'demo-media');
}

/** Links `<data>/demo-media` to the cache, so the server writes the demo
 *  videos once and every later throwaway server finds them there. Without the
 *  link, the server writes them in its own folder, as before. */
export function shareDemoMedia(data: string, cache: string = demoMediaCache()): void {
  try {
    mkdirSync(cache, { recursive: true });
    const first = readdirSync(cache).length === 0;
    symlinkSync(cache, join(data, 'demo-media'), 'junction');
    if (first) {
      console.log(`writing the demo videos takes up to half a minute, once: ${cache} keeps them`);
    }
  } catch {
    console.log('writing its demo videos takes up to half a minute');
  }
}

/** The `docker run` arguments that mount the cache over the container's
 *  `/data/demo-media`, or none when the cache folder cannot be made. */
export function demoMediaVolume(cache: string = demoMediaCache()): string[] {
  try {
    mkdirSync(cache, { recursive: true });
    return ['--volume', `${cache}:/data/demo-media`];
  } catch {
    return [];
  }
}
