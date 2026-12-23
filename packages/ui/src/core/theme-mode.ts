import { deviceStorage } from '@kromatv/client';
import { Appearance } from 'react-native';
import type { DeviceStore } from '#ui/lib/device/device-store';
import { webDocument } from '#ui/lib/dom/dom';
import { WEB } from '#ui/lib/platform';
import type { StyleRuntime } from './style-runtime';

export type ThemeMode = 'system' | 'light' | 'dark';

export const THEME_COOKIE = 'kroma-theme';

const THEME_KEY = 'kroma:theme';

const MODES: readonly unknown[] = ['system', 'light', 'dark'] satisfies ThemeMode[];

export const isThemeMode = (v: unknown): v is ThemeMode => MODES.includes(v);

// A cookie on the web because the SERVER has to read it and stamp the ground
// before the page is sent; device storage where there is no server.

const COOKIE = new RegExp(String.raw`(?:^|;\s*)${THEME_COOKIE}=([^;]+)`);

const inCookies = (jar = webDocument()?.cookie ?? '') => COOKIE.exec(jar)?.[1];

const storeOr = (storage?: DeviceStore | null) =>
  storage === undefined ? deviceStorage() : storage;

function onDevice(storage?: DeviceStore | null): string | null | undefined {
  try {
    return storeOr(storage)?.getItem(THEME_KEY);
  } catch {
    return null; /* storage unavailable */
  }
}

function store(mode: ThemeMode, storage?: DeviceStore | null): void {
  if (WEB) {
    const doc = webDocument();
    if (doc) {
      doc.cookie = `${THEME_COOKIE}=${mode};path=/;max-age=31536000;samesite=lax`;
    }
    return;
  }
  try {
    storeOr(storage)?.setItem(THEME_KEY, mode);
  } catch {
    /* storage unavailable */
  }
}

/** The ground a mode resolves to right now. Anything `system` cannot be told
 *  about reads as dark, the product's default ground. */
export function resolveMode(mode: ThemeMode): 'light' | 'dark' {
  if (mode !== 'system') {
    return mode;
  }
  return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
}

export function readMode(cookie?: string, storage?: DeviceStore | null): ThemeMode {
  const found = WEB ? inCookies(cookie) : onDevice(storage);
  return isThemeMode(found) ? found : 'system';
}

/**
 * Stamps the ground on the document, which on a browser is the whole switch:
 * every colour is a custom property, so `[data-theme]` repaints without a
 * re-render, and `system` is stamped as ABSENCE for the media query to answer.
 * React Native has no cascade, so there the store moves instead.
 */
export function applyMode(mode: ThemeMode, runtime: StyleRuntime): void {
  runtime.setMode(mode);
}
export function writeMode(
  mode: ThemeMode,
  runtime: StyleRuntime,
  storage?: DeviceStore | null,
): void {
  store(mode, storage);
  runtime.setMode(mode);
}
