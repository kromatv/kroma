export type DeviceKind = 'tv' | 'mobile' | 'desktop';

function match<T extends string>(s: string, table: readonly (readonly [RegExp, T])[]): T | null {
  for (const [re, label] of table) {
    if (re.test(s)) {
      return label;
    }
  }
  return null;
}

// `Kroma/<version> (<model>; <os> <version>)`: the platform's own user agent names nothing.
// Written so a near miss cannot backtrack.
const NATIVE_UA = /^kroma\/[^\s(]+\s+\(([^;()]+);([^)]*)\)/i;

const KINDS: [RegExp, DeviceKind][] = [
  [/tv|tizen|web0s|webos|smart-tv|crkey/, 'tv'],
  [/mobi|iphone|ipad|ipod|android/, 'mobile'],
];
const BROWSERS: [RegExp, string][] = [
  // A client from before NATIVE_UA.
  [/^kroma\//, 'Kroma'],
  [/firefox|fxios/, 'Firefox'],
  [/edg/, 'Edge'],
  [/chrome|crios|crmo/, 'Chrome'],
  [/safari/, 'Safari'],
];
const OSES: [RegExp, string][] = [
  [/windows/, 'Windows'],
  [/tvos/, 'tvOS'],
  [/iphone|ipad|ipod|\bios\b/, 'iOS'],
  [/mac os x|macintosh/, 'macOS'],
  // Televisions first: a Tizen or webOS set is Linux, and an Android TV says Android.
  [/tizen/, 'Tizen'],
  // LG ships both spellings.
  [/web0s|webos/, 'webOS'],
  [/android tv/, 'Android TV'],
  [/android/, 'Android'],
  [/cros/, 'ChromeOS'],
  [/linux/, 'Linux'],
];

// A native user agent names the hardware, which tells two phones apart.
function namesIn(ua: string): (string | null | undefined)[] {
  const [, model, platform = ''] = NATIVE_UA.exec(ua) ?? [];
  return model === undefined
    ? [match(ua.toLowerCase(), BROWSERS), match(ua.toLowerCase(), OSES)]
    : [model.trim(), match(platform.toLowerCase(), OSES)];
}

/** Best-effort; falls back to `unknown` / `desktop` on an unrecognised UA. */
export function deviceInfo(
  ua: string | null | undefined,
  unknown: string,
): { label: string; kind: DeviceKind } {
  const raw = (ua ?? '').trim();
  return {
    label: namesIn(raw).filter(Boolean).join(' · ') || unknown,
    kind: match(raw.toLowerCase(), KINDS) ?? 'desktop',
  };
}
