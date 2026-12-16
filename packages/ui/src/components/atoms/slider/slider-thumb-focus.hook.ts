import { type Ref, useRef } from 'react';
import type { View } from 'react-native';
import type { FocusHandle } from '#ui/components/atoms/focusable';
import { useFocusServices } from '#ui/lib/focus/focus-services-context';

type ThumbHost = View & { focus?: () => void };

export interface ThumbFocus {
  focus: (at: number) => void;
  handle: (at: number) => Ref<FocusHandle>;
  host: (at: number) => Ref<View>;
  mirrored: (at: number) => boolean;
}

/** Collects every thumb's handles, so a press on the track can focus the thumb
 *  it moved: the remote's focus and the browser's both. `mirrored` says whether
 *  a thumb holds the browser's focus, where its own keys reach it directly. */
export function useThumbFocus(): ThumbFocus {
  const handles = useRef<(FocusHandle | null)[]>([]);
  const hosts = useRef<(ThumbHost | null)[]>([]);
  const { mirror } = useFocusServices();
  return {
    focus: (at) => {
      handles.current[at]?.focus();
      hosts.current[at]?.focus?.();
    },
    handle: (at) => (next) => {
      handles.current[at] = next;
    },
    host: (at) => (next) => {
      hosts.current[at] = next;
    },
    mirrored: (at) => mirror.isMirrored(hosts.current[at]),
  };
}
