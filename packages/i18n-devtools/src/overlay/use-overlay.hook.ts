import { useEffect } from 'react';
import type { Outline } from '../live';
import { installHighlight } from './highlight';
import { installProbe } from './probe';

/** Outlines the strings on the page and names the one under the pointer, while `outline` is on. */
export function useOverlay(outline: Outline, editor: string | null): void {
  useEffect(() => {
    if (outline === 'off') {
      return undefined;
    }
    const stopHighlight = installHighlight(outline);
    const stopProbe = installProbe(outline, editor);
    return () => {
      stopProbe();
      stopHighlight();
    };
  }, [outline, editor]);
}
