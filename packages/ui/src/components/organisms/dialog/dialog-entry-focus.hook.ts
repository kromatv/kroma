import { type RefObject, useEffect } from 'react';
import type { View } from 'react-native';
import { webDocument } from '#ui/lib/dom/dom';
import { canFocus, claimsFocus, firstControl } from './panel-controls';

function enter(panel: HTMLElement): void {
  const entry = firstControl(panel);
  if (!entry) {
    panel.setAttribute('tabindex', '-1');
  }
  (entry ?? panel).focus();
}

// Chrome lets a scroll container take the focus, and react-native-web's modal
// trap focuses the first node it can each time it runs: both land on a stop that
// draws no ring and reads as nothing.
function keepOnControls(page: Document, panel: HTMLElement): () => void {
  const onFocus = ({ target }: FocusEvent) => {
    if (target instanceof HTMLElement && panel.contains(target) && !claimsFocus(target)) {
      firstControl(panel)?.focus();
    }
  };
  page.addEventListener('focusin', onFocus);
  return () => page.removeEventListener('focusin', onFocus);
}

function giveBack(page: Document, opener: HTMLElement | null): void {
  const at = page.activeElement;
  const lost = !at || at === page.body;
  if (lost && opener?.isConnected) {
    opener.focus();
  }
}

/**
 * Opens the panel on the first control it holds and keeps the focus there
 * rather than on the panel's own furniture, then hands it back to whatever
 * opened the dialog. A panel that holds no control takes the focus itself,
 * where its title is the accessible name a reader hears; one whose content
 * already claimed the focus is left alone.
 */
export function useDialogEntryFocus(panel: RefObject<View | null>): void {
  useEffect(() => {
    const page = webDocument();
    const box: unknown = panel.current;
    if (!page || !(box instanceof HTMLElement)) {
      return undefined;
    }
    const was = page.activeElement;
    const opener = canFocus(was) && !box.contains(was) ? was : null;
    if (opener) {
      enter(box);
    }
    const release = keepOnControls(page, box);
    return () => {
      release();
      giveBack(page, opener);
    };
  }, [panel]);
}
