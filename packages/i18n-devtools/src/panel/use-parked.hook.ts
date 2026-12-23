import { useEffect } from 'react';
import { readSession } from '../session';
import { anchor, placeAsLeft } from './drag';

/** Keeps the open panel where a drag left it, and the closed one in its corner. */
export function useParked(host: HTMLElement, { open }: Readonly<{ open: boolean }>): void {
  useEffect(() => {
    if (open) {
      placeAsLeft(host, readSession());
    } else {
      anchor(host);
    }
  }, [open, host]);
}
