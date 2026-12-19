import type { GoogleCastBridge } from '@kromatv/core';
import { useState } from 'react';
import { createGoogleCastBridge } from './google-cast-bridge';
import { nativeGoogleCastSdk } from './sdk';

function nativeBridge(): GoogleCastBridge | undefined {
  const sdk = nativeGoogleCastSdk();
  return sdk ? createGoogleCastBridge(sdk) : undefined;
}

/** This phone's Google Cast sender, made once per mount, or undefined in a
 *  build without the Cast SDK's native half (Expo Go, a test). */
export function useGoogleCastBridge(): GoogleCastBridge | undefined {
  const [bridge] = useState(nativeBridge);
  return bridge;
}
