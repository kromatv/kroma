// `remux` plays the HLS master through hls.js, `shaka` through Shaka, even for a file the browser
// plays directly.

export type WebEnginePref = 'auto' | 'direct' | 'remux' | 'shaka';

const KEY = 'kroma:web-engine';
const ALL: ReadonlySet<string> = new Set(['auto', 'direct', 'remux', 'shaka']);

export function isWebEnginePref(value: string): value is WebEnginePref {
  return ALL.has(value);
}

/** The saved engine preference for this device, or `auto`. */
export function getWebEnginePref(): WebEnginePref {
  try {
    const v = localStorage.getItem(KEY);
    if (v && isWebEnginePref(v)) {
      return v;
    }
  } catch {
    /* storage unavailable */
  }
  return 'auto';
}

export function setWebEnginePref(p: WebEnginePref): void {
  try {
    localStorage.setItem(KEY, p);
  } catch {
    /* storage unavailable */
  }
}
