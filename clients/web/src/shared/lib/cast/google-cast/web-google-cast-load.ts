import type { GoogleCastBridge } from '@kromatv/core';
import { z } from 'zod';
import { readCastSdk } from './cast-sdk';
import { createWebGoogleCast } from './web-google-cast';

/** Google's Web Sender SDK with the Cast Application Framework. */
export const CAST_SENDER_URL =
  'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';

const Brands = z.object({ brands: z.array(z.object({ brand: z.string() })) });

/** The parts of a window the Web Sender is loaded through. */
export interface CastPage {
  isSecureContext: boolean;
  navigator: object;
  document: Document;
}

const loads = new WeakMap<CastPage, Promise<GoogleCastBridge | null>>();

/** Whether this page can cast with the Web Sender: a secure context in a
 *  Chromium browser. */
export function canWebCast(win: CastPage): boolean {
  const ua = Brands.safeParse(Reflect.get(win.navigator, 'userAgentData'));
  return win.isSecureContext && ua.success && ua.data.brands.some((b) => b.brand === 'Chromium');
}

function inject(win: CastPage): Promise<GoogleCastBridge | null> {
  return new Promise((resolve) => {
    Reflect.set(win, '__onGCastApiAvailable', (isAvailable: unknown) => {
      const sdk = isAvailable === true ? readCastSdk(win) : null;
      resolve(sdk && createWebGoogleCast(sdk));
    });
    const script = win.document.createElement('script');
    script.src = CAST_SENDER_URL;
    script.async = true;
    script.addEventListener('error', () => resolve(null));
    win.document.head.append(script);
  });
}

/** This page's Google Cast bridge, loading the SDK the first time it is asked
 *  for. Null where the page cannot cast, the script did not load, or the SDK
 *  says Cast is unavailable. */
export function webGoogleCast(win: CastPage): Promise<GoogleCastBridge | null> {
  if (!canWebCast(win)) {
    return Promise.resolve(null);
  }
  const known = loads.get(win);
  if (known) {
    return known;
  }
  const loading = inject(win);
  loads.set(win, loading);
  return loading;
}
