// Every test starts clean, whatever the one before it left: nothing mounted, no
// calls counted, the real globals, environment and clock, an empty page and
// empty storage. A test file undoes none of these itself.

import * as timers from 'node:timers';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// `waitFor` defaults to giving up after 1000ms, which is a wall-clock budget on
// a machine whose speed the test cannot see. Under `test:coverage` the istanbul
// transform slows every render, and a CI runner is slower again: a settings-row
// test that takes ~200ms here took 1069ms there and failed on the 69ms, which
// failed the whole Sonar scan and with it the coverage upload. Raising the
// ceiling costs a passing test nothing, because `waitFor` polls and returns the
// moment its condition holds; it only buys a loaded machine room to finish.
configure({ asyncUtilTimeout: 5000 });

// `__DEV__` is a React Native global that Metro's transform defines. Anything
// reaching `expo-modules-core` under this runner hits a bare reference to it
// and dies at import time, before a single test runs. `false` because the one
// thing it guards is a warning this runner doesn't need to hear.
(globalThis as { __DEV__?: boolean }).__DEV__ ??= false;

// Node 26 defines `localStorage` and `sessionStorage` globals of its own, and
// they are unavailable without `--localstorage-file`: reading one warns and
// answers `undefined`. In vitest's jsdom environment `window IS globalThis`, so
// Node's accessors already hold both names and jsdom never installs its own
// Storage over them. A test then reads `undefined` and the first
// `localStorage.clear()` throws before it has run a line.
//
// Both slots are `configurable`, so a working store goes in. In memory and per
// worker, which is what a test wants anyway; a runtime that already has a usable
// one (CI's Node 22) keeps it.
function memoryStorage(): Storage {
  const entries = new Map<string, string>();
  return {
    get length() {
      return entries.size;
    },
    key: (index: number) => [...entries.keys()][index] ?? null,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, String(value));
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
    clear: () => {
      entries.clear();
    },
  };
}

// Only where a DOM is expected. The `node` environment is where the native
// tests run, and one of them asserts a device with no store at all: handing it
// one would make it pass for the wrong reason.
const page = typeof document === 'undefined' ? undefined : document;
const hasDom = page !== undefined;

for (const name of hasDom ? (['localStorage', 'sessionStorage'] as const) : []) {
  let usable = false;
  try {
    usable = Boolean(Reflect.get(globalThis, name));
  } catch {
    usable = false;
  }
  if (usable) {
    continue;
  }
  try {
    Object.defineProperty(globalThis, name, {
      value: memoryStorage(),
      configurable: true,
      writable: true,
    });
  } catch {
    // A runtime that refuses the redefinition keeps whatever it had.
  }
}

const clock = {
  setTimeout: timers.setTimeout,
  clearTimeout: timers.clearTimeout,
  setInterval: timers.setInterval,
  clearInterval: timers.clearInterval,
  setImmediate: timers.setImmediate,
  clearImmediate: timers.clearImmediate,
};

function emptyPage() {
  document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  document.body.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', bubbles: true }));
  document.body.replaceChildren();
  for (const link of document.head.querySelectorAll('link')) {
    link.remove();
  }
  document.documentElement.removeAttribute('lang');
  document.documentElement.removeAttribute('dir');
  Reflect.deleteProperty(document.documentElement, 'clientWidth');
  Reflect.deleteProperty(document.documentElement, 'clientHeight');
  Reflect.deleteProperty(document, 'visibilityState');
  for (const name of Object.getOwnPropertyNames(navigator)) {
    Reflect.deleteProperty(navigator, name);
  }
  history.replaceState(null, '', '/');
  window.dispatchEvent(new Event('resize'));
  localStorage.clear();
  sessionStorage.clear();
}

function letGoOfTheMouse(drawnInto: readonly Element[]) {
  for (const root of drawnInto) {
    root.dispatchEvent(new MouseEvent('mouseup'));
  }
}

function startClean() {
  const drawnInto = [...(page?.body.children ?? [])];
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  Object.assign(globalThis, clock);
  if (hasDom) {
    letGoOfTheMouse(drawnInto);
    emptyPage();
  }
}

startClean();
afterEach(startClean);
