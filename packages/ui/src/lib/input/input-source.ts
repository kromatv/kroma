// A control the pointer just entered is already in view: scrolling to it parks another one under
// the cursor, which scrolls in turn. The wheel counts as the pointer, and any key arms the reveal
// again.

import { createContext, useContext, useEffect, useState } from 'react';
import { sharedLease } from '#ui/core/shared-lease';
import { webWindow } from '../dom/dom';
import { fingersDrive } from './input-kind';

/** How a host treats the pointer. */
export interface InputSourceOptions {
  pointerShowsFocus?: boolean;
  pointerFirst?: boolean;
}

const POINTER_KINDS = ['mousemove', 'wheel', 'pointerdown'];
const WALKING_KEYS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

function walksFocus(event: KeyboardEvent): boolean {
  return WALKING_KEYS.has(event.key) && !event.altKey && !event.ctrlKey && !event.metaKey;
}

interface Modality {
  pointerDrove: boolean;
  walked: boolean;
  fingers: boolean;
}

function listen(modality: Modality): () => void {
  const win = webWindow();
  const pointer = () => {
    modality.pointerDrove = true;
    modality.walked = false;
  };
  const keys = (event: KeyboardEvent) => {
    modality.pointerDrove = false;
    modality.fingers = false;
    modality.walked = walksFocus(event);
  };
  const pointerOptions = { capture: true, passive: true };
  for (const kind of POINTER_KINDS) {
    win?.addEventListener(kind, pointer, pointerOptions);
  }
  win?.addEventListener('keydown', keys, true);
  return () => {
    for (const kind of POINTER_KINDS) {
      win?.removeEventListener(kind, pointer, true);
    }
    win?.removeEventListener('keydown', keys, true);
  };
}

/** Pointer modality and its listeners have the same lifetime as their host. */
export function createInputSource({
  pointerShowsFocus = false,
  pointerFirst = false,
}: InputSourceOptions = {}) {
  const modality: Modality = { pointerDrove: pointerFirst, walked: false, fingers: fingersDrive() };
  return {
    pointerDriving: () => modality.pointerDrove,
    focusHidden: () => (modality.pointerDrove || modality.fingers) && !pointerShowsFocus,
    focusWalked: () => modality.walked,
    /** Told by a remote or a keyboard the page has no events of. */
    keysDrive: () => {
      modality.pointerDrove = false;
    },
    retain: sharedLease(() => {
      const stop = listen(modality);
      return () => {
        stop();
        modality.pointerDrove = pointerFirst;
        modality.walked = false;
        modality.fingers = fingersDrive();
      };
    }),
  };
}
const Context = createContext<ReturnType<typeof createInputSource> | null>(null);
export const InputSourceProvider = Context.Provider;
export const useInputSourceParent = () => useContext(Context);
function useInputSource(): ReturnType<typeof createInputSource> {
  const parent = useContext(Context);
  const [owned] = useState(() => parent ?? createInputSource());
  const source = parent ?? owned;
  useEffect(() => (parent ? undefined : source.retain()), [parent, source]);
  return source;
}
export function usePointerDriving(): () => boolean {
  return useInputSource().pointerDriving;
}
export function useFocusHidden(): () => boolean {
  return useInputSource().focusHidden;
}
/** Whether the last input was a key that walks the focus (Tab or an arrow), so
 *  a focus landing now is one the viewer moved there, not one a closing menu or
 *  dialog handed back. */
export function useFocusWalked(): () => boolean {
  return useInputSource().focusWalked;
}
