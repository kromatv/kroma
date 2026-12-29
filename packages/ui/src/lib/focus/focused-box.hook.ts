import { useLayoutEffect, useState } from 'react';
import type { AnchorRect } from '#ui/lib/popup/anchor';
import { measureAnchor } from '#ui/lib/popup/anchored-panel';
import { useFocusServices } from './focus-services-context';

type Box = AnchorRect | null;

function measure(control: unknown, into: (box: Box) => void): void {
  if (control) {
    measureAnchor({ current: control }, into);
  } else {
    into(null);
  }
}

/** The box, in the window, of the control that held the focus when `asked` last turned true. Null
 *  when none did, undefined until it is measured. */
export function useFocusedBox({ asked }: Readonly<{ asked: boolean }>): Box | undefined {
  const { holder } = useFocusServices();
  const [box, setBox] = useState<Box | undefined>(undefined);
  const [was, setWas] = useState(asked);
  if (was !== asked) {
    setWas(asked);
    setBox(asked ? undefined : box);
  }
  useLayoutEffect(() => {
    if (asked) {
      measure(holder.view(), setBox);
    }
  }, [asked, holder]);
  return box;
}
