import type { DeviceId } from '#site/lib/download-devices';

/** What a browser says about the device it runs on. */
export type Visitor = Pick<Navigator, 'userAgent' | 'maxTouchPoints'>;

const GUESSES: readonly (readonly [RegExp, DeviceId])[] = [
  // Before the rest: a Tizen set also says SMART-TV, and an LG set Linux.
  [/\btizen\b/i, 'samsung'],
  [/\bweb0s\b|\bwebos\b/i, 'lg'],

  // Before the phones: a television reports Android too.
  [/\b(googletv|android tv|bravia|aft[mbtks]|crkey)\b/i, 'android-tv'],

  [/\b(iphone|ipad|ipod)\b/i, 'iphone'],
  [/\bandroid\b/i, 'android'],
  [/\bmac os x\b|\bmacintosh\b/i, 'macos'],
  [/\bwindows\b/i, 'windows'],
  [/\b(x11|linux|ubuntu|fedora|debian)\b/i, 'linux'],
];

/**
 * The device a browser runs on, or null when it says nothing useful. Only a
 * guess: a Steam Deck says Linux. It chooses what the page opens on and never
 * removes anything.
 */
export function guessDevice({ userAgent, maxTouchPoints }: Visitor): DeviceId | null {
  const device = GUESSES.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
  // An iPad says it is a Mac, and no Mac has a screen to touch.
  return device === 'macos' && maxTouchPoints > 1 ? 'iphone' : device;
}
