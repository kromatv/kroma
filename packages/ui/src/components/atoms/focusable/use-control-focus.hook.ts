import { type RefObject, useState } from 'react';
import type { View } from 'react-native';
import { useFocusEntry } from '#ui/lib/focus/focus-entry';
import { useFocusLift } from '#ui/lib/focus/focus-lift';
import { usePlatformHoldsFocus } from '#ui/lib/focus/focus-platform';
import { useFocusReport } from '#ui/lib/focus/focus-report';
import type { FocusServices } from '#ui/lib/focus/focus-services';
import { usePerfSampler } from '#ui/lib/perf/perf-provider.component';
import { useRevealOnFocusBy } from '#ui/lib/scroll/use-reveal-on-focus.hook';
import type { FocusableProps } from './focusable-types';

type Box = RefObject<View | null>;

function useFocusNews({ probe, source, holder }: FocusServices, box: Box) {
  const lift = useFocusLift();
  const { markFocusSettled } = useFocusEntry();
  const perf = usePerfSampler();
  const reveal = useRevealOnFocusBy(box, source.pointerDriving);
  const report = useFocusReport();
  const taken = () => {
    // Everything between this control and the screen rises with it; a control
    // lifted inside a row is still under the NEXT row without this.
    lift?.(true);
    // Where the ring landed, for the reading-order walk Tab does.
    probe.noteFocus(box.current);
    holder.hold(box.current);
    perf?.markFocus();
    // The screen now has a focus owner, so a control that mounts later must not
    // take it away.
    markFocusSettled();
    reveal();
    report?.();
  };
  const lost = () => {
    lift?.(false);
    holder.drop(box.current);
  };
  return { taken, lost };
}

/** Whether a control holds the focus, its own or the one its caller gives, and
 *  what taking and losing it does. */
export function useControlFocus(
  { focused: given, onFocus, onBlur }: Pick<FocusableProps, 'focused' | 'onFocus' | 'onBlur'>,
  services: FocusServices,
  box: Box,
) {
  const [own, setOwn] = useState(false);
  const dormant = usePlatformHoldsFocus();
  const { taken, lost } = useFocusNews(services, box);
  const take = () => {
    taken();
    setOwn(true);
    onFocus?.();
  };
  const lose = () => {
    lost();
    setOwn(false);
    onBlur?.();
  };
  return { focused: (given ?? own) && !dormant, take, lose };
}
