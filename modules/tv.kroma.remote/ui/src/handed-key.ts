const KEY = /^KROMA(?:-[0-9A-Z]{5}){5}$/;

/** The licence key KROMA's site opened this page with, after the `#` of its address. */
export function handedKey(): string | null {
  const key = new URLSearchParams(globalThis.location?.hash.slice(1)).get('plus');
  return key && KEY.test(key) ? key : null;
}

/** Takes that key out of the address once it was used. */
export function dropHandedKey(): void {
  if (handedKey()) {
    const { pathname, search } = globalThis.location;
    globalThis.history.replaceState(globalThis.history.state, '', `${pathname}${search}`);
  }
}
