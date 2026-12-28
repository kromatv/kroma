import { useEffect, useRef, useState } from 'react';
import { saveIcon } from '../lib/studio-api';

const PAUSE_MS = 250;

/** `untouched` until the first change, then what became of the last one. */
export type SaveState =
  | { kind: 'untouched' | 'saving' | 'saved' }
  | { kind: 'failed'; why: string };

/** Saves `svg` a moment after each change, one save at a time and in order. */
export function useAutosave(svg: string | null): SaveState {
  const [state, setState] = useState<SaveState>({ kind: 'untouched' });
  const sent = useRef(svg);
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    if (svg === null || svg === sent.current) {
      return undefined;
    }
    const save = async () => {
      setState({ kind: 'saving' });
      const why = await saveIcon(svg);
      if (why !== null) {
        sent.current = null;
      }
      setState(why === null ? { kind: 'saved' } : { kind: 'failed', why });
    };
    const pause = setTimeout(() => {
      sent.current = svg;
      queue.current = queue.current.then(save);
    }, PAUSE_MS);
    return () => clearTimeout(pause);
  }, [svg]);

  return state;
}
