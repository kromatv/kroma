import { type RefObject, useMemo } from 'react';
import { webDocument } from '#ui/lib/dom/dom';
import type { FocusServices } from '#ui/lib/focus/focus-services';
import { WEB } from '#ui/lib/platform';

/** The key props a browser element answers Enter and Space with; null where nothing does. */
export type KeyProps = {
  tabIndex: number;
  onKeyDown: (event: { nativeEvent: { key: string }; preventDefault: () => void }) => void;
} | null;

interface Answers {
  press: RefObject<() => void>;
  tabbable: boolean;
  owns: (key: string) => boolean;
}

const answering = ({ press, tabbable, owns }: Answers): KeyProps => ({
  tabIndex: tabbable ? 0 : -1,
  onKeyDown: (event) => {
    if (!owns(event.nativeEvent.key)) {
      return;
    }
    event.preventDefault();
    press.current();
  },
});

const isPressKey = (key: string) => key === 'Enter' || key === ' ';

const focusedElement = () => webDocument()?.activeElement ?? null;

/** Enter and Space presses for a control on the browser targets, null on native. */
function useKeyPress(
  active: boolean,
  role: string,
  press: RefObject<() => void>,
  mirror: FocusServices['mirror'],
  tabbable = true,
): { pressable: KeyProps; view: KeyProps } | null {
  return useMemo(() => {
    if (!WEB || !active) {
      return null;
    }
    return {
      pressable: answering({ press, tabbable, owns: (key) => key === ' ' && role !== 'button' }),
      view: answering({
        press,
        tabbable,
        owns: (key) => isPressKey(key) && !mirror.isMirrored(focusedElement()),
      }),
    };
  }, [active, role, press, mirror, tabbable]);
}

export { useKeyPress };
