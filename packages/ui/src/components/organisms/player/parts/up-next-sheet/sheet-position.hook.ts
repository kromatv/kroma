import { useDeferredValue, useState } from 'react';
import { type LayoutChangeEvent, useWindowDimensions } from 'react-native';
import { useSheetSlide } from '#ui/lib/player/sheet-slide.hook';

/** How much of a parked sheet stays on the stage: its title and a first line. The
 * player's bottom chrome clears exactly this much. */
export const PEEK_HEIGHT = 150;

/** The same on a stage too short for that line, as a phone on its side: the title alone. */
export const PEEK_TITLE_HEIGHT = 72;

/** How much of the stage an open sheet covers. */
export const SHEET_FRACTION = 0.82;

const PEEK_LIFT = 10;

interface SheetPlace {
  open: boolean;
  peek: number;
}

/** Where the sheet stands: risen, parked, or parked and lifted a little under a
 * cursor. `live` follows `open` a render later, so the slide starts before the
 * grid is drawn. */
export function useSheetPosition({ open, peek }: SheetPlace) {
  // Seeded from the stage so the first frame is already parked: a height that
  // starts at 0 and corrects on layout flashes full-screen over the film.
  const { height: stageHeight } = useWindowDimensions();
  const [sheetHeight, setSheetHeight] = useState(() => Math.round(stageHeight * SHEET_FRACTION));
  const live = useDeferredValue(open);
  const [hovered, setHovered] = useState(false);
  if (open && hovered) {
    setHovered(false);
  }
  const lift = hovered && !live ? PEEK_LIFT : 0;

  // In pixels, never a percentage string: react-native-web resolves a percentage
  // transform against the element's own box and native React Native cannot
  // interpret one at all, so the sheet would never park on Apple TV.
  const parked = Math.max(0, sheetHeight - peek);
  return {
    live,
    slide: useSheetSlide(open, parked - lift),
    onLayout: (event: LayoutChangeEvent) =>
      setSheetHeight(Math.round(event.nativeEvent.layout.height)),
    onHover: setHovered,
  };
}
