import type { GoogleCastBridge } from '@kromatv/core';
import { useEffect, useState } from 'react';
import { webGoogleCast } from './web-google-cast-load';

/** The page's Google Cast bridge once the Web Sender SDK is up, and undefined
 *  until then or where this browser cannot cast. */
export function useWebGoogleCast(): GoogleCastBridge | undefined {
  const [bridge, setBridge] = useState<GoogleCastBridge>();
  useEffect(() => {
    let live = true;
    void webGoogleCast(window).then((found) => {
      if (live && found) {
        setBridge(found);
      }
    });
    return () => {
      live = false;
    };
  }, []);
  return bridge;
}
