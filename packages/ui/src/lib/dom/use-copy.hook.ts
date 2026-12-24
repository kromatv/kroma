// Copy to the clipboard, and the confirmation that follows it: the write, the
// tick, and the reason a control has to say when the write was refused.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { webWindow } from '#ui/lib/dom/dom';
import { useKitSettings } from '#ui/lib/kit-settings';
import { WEB } from '#ui/lib/platform';

// Long enough to be read, short enough that a second copy is not blocked
// behind it.
const CONFIRM_MS = 1200;

/** What a copy control is currently saying. `failed` exists because a refused
 * write is common (see {@link useCopy}) and a control that silently does nothing
 * is the one outcome a reader cannot tell apart from a broken build. */
type CopyState = 'idle' | 'copied' | 'failed';

interface Copier {
  /** False where the platform has no clipboard at all - a television, a phone -
   * and the app gave the kit no `copyText`. A control renders NOTHING there
   * rather than a dead affordance. It starts true on every web target,
   * prerendered or not, so a hydrating page and its markup agree, and is
   * re-read once the document is there. */
  available: boolean;
  /** `copied` or `failed` for a beat after an attempt, then `idle` again. Call
   * sites index their label, glyph and ink off it. */
  state: CopyState;
  copy: (text: string | undefined) => void;
}

function subscribeNever(): () => void {
  return () => {};
}

function clipboard(): Clipboard | undefined {
  return webWindow()?.navigator?.clipboard;
}

// `writeText` rejects whenever the document does not have focus: devtools has
// it, or the page is in a cross-origin frame.
function writeToPage(text: string): Promise<boolean> | undefined {
  return clipboard()
    ?.writeText(text)
    .then(
      () => true,
      () => false,
    );
}

/** The app's `copyText`, else the clipboard where the platform has one, a
 * write, and a tick that reverts on its own. */
function useCopy(): Copier {
  const { copyText = writeToPage } = useKitSettings();
  const available = useSyncExternalStore(
    subscribeNever,
    () => copyText !== writeToPage || Boolean(clipboard()),
    () => WEB,
  );
  const [state, setState] = useState<CopyState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = useCallback(
    (text: string | undefined) => {
      if (!text) {
        return;
      }
      void copyText(text)?.then((copied) => {
        setState(copied ? 'copied' : 'failed');
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setState('idle'), CONFIRM_MS);
      });
    },
    [copyText],
  );

  return { available, state, copy };
}

export type { CopyState };
export { useCopy };
