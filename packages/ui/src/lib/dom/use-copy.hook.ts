import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { webWindow } from '#ui/lib/dom/dom';
import { useKitSettings } from '#ui/lib/kit-settings';
import { WEB } from '#ui/lib/platform';

const CONFIRM_MS = 1200;

/** What a copy control is currently saying. `failed` exists because a refused
 * write is common (see {@link useCopy}) and a control that silently does nothing
 * is the one outcome a reader cannot tell apart from a broken build. */
type CopyState = 'idle' | 'copied' | 'failed';

interface Copier {
  /** False without a clipboard or a `copyText` of the app's: a control draws nothing there. True on
   * every web target, prerendered or not, so the markup agrees while it hydrates. */
  available: boolean;
  /** `copied` or `failed` for a moment after an attempt, then `idle` again. */
  state: CopyState;
  copy: (text: string | undefined) => void;
}

function subscribeNever(): () => void {
  return () => {};
}

function clipboard(): Clipboard | undefined {
  return webWindow()?.navigator?.clipboard;
}

// `writeText` rejects when the document has no focus: devtools has it, or the page is in a
// cross-origin frame.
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
