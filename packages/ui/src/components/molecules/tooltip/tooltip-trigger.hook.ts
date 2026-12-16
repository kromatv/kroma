import { useEffect, useRef, useState } from 'react';
import { useFocusWalked } from '#ui/lib/input/input-source';
import { canHover, type HoverEvent } from '#ui/lib/pointer/use-hover.hook';

const SHOW_DELAY_MS = 300;

function useDelayedOpen() {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    },
    [],
  );
  const show = () => {
    if (!open && timer.current === null) {
      timer.current = setTimeout(() => {
        timer.current = null;
        setOpen(true);
      }, SHOW_DELAY_MS);
    }
  };
  const hide = () => {
    if (timer.current) {
      clearTimeout(timer.current);
    }
    timer.current = null;
    setOpen(false);
  };
  return { open, show, hide };
}

/**
 * Whether a tooltip shows, and the handlers for the element around its child.
 * It shows a moment after a mouse or a pen moves over the child, or after keys
 * walk the focus onto it. A finger never shows it, nor does a page sliding
 * under a pointer at rest, nor a focus handed back as a menu or a dialog
 * closes. Pressing the child puts it away until the pointer leaves.
 */
export function useTooltipTrigger() {
  const { open, show, hide } = useDelayedOpen();
  const pressed = useRef(false);
  const focusWalked = useFocusWalked();
  return {
    open,
    triggerProps: {
      onPointerMove: (event: HoverEvent) => {
        if (canHover(event) && !pressed.current) {
          show();
        }
      },
      onPointerDown: () => {
        pressed.current = true;
        hide();
      },
      onPointerLeave: () => {
        pressed.current = false;
        hide();
      },
      onFocusCapture: () => {
        if (focusWalked()) {
          show();
        }
      },
      onBlurCapture: hide,
    },
  };
}
