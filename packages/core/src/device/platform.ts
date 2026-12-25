// Each takes the user agent as an argument: callers disagree on what a missing `navigator` means.

function hasGlobal(name: string): boolean {
  return Reflect.get(globalThis, name) !== undefined;
}

/** Samsung Tizen: the UA carries "Tizen" and the platform injects the `tizen`
 * web-API bridge (used by discover.ts / remote.ts). */
export function isTizenRuntime(ua: string): boolean {
  return /Tizen/i.test(ua) || hasGlobal('tizen');
}

/** LG webOS: firmwares disagree on the spelling, "Web0S" with a digit zero on
 * the TVs and "webOS" elsewhere, and the platform injects the `webOS` service
 * bridge (used by discover.ts). Both spellings and the bridge count. */
export function isWebOsRuntime(ua: string): boolean {
  return /Web0S|webOS/i.test(ua) || hasGlobal('webOS');
}
