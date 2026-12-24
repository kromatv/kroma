import { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import type { SheetView } from './sheet-menu.component';

interface Opening {
  visible: boolean;
  initialView: SheetView;
}

/** The view the sheet is on. The Modal stays mounted between opens, so each open
 * resets to `initialView` rather than resuming wherever the last visit ended. */
export function useSheetView({ visible, initialView }: Opening) {
  const [view, setView] = useState<SheetView>(initialView);
  const [opened, setOpened] = useState({ visible, initialView });
  if (opened.visible !== visible || opened.initialView !== initialView) {
    setOpened({ visible, initialView });
    if (visible) {
      setView(initialView);
    }
  }
  return { view, show: setView };
}

/** Slides each new view in: from the right on the way down, from the left on the
 * way back to the menu. */
export function useViewSlide(view: SheetView) {
  const [slide] = useState(() => new Animated.Value(1));
  const previous = useRef(view);
  useEffect(() => {
    if (previous.current === view) {
      return;
    }
    previous.current = view;
    slide.setValue(0);
    Animated.timing(slide, {
      toValue: 1,
      duration: 220,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [view, slide]);
  const outputRange = [view === 'menu' ? -28 : 28, 0];
  return {
    opacity: slide,
    transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange }) }],
  };
}
