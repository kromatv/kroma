import type { ViewStyle } from 'react-native';

const WIDE = 900;
const WIDE_PANEL = 360;
const PHONE_PANEL = 300;

/** Where the room panel goes in a window: `beside` the picture, `panelWidth`
 *  wide, or under it, the picture `pictureHeight` tall at 16:9. */
export type PanelPlacement =
  | { beside: true; panelWidth: number }
  | { beside: false; pictureHeight: number };

/** The styles of the picture and of the panel, null where there is no panel. */
export interface DockStyles {
  picture: ViewStyle;
  panel: ViewStyle | null;
}

const FILL: ViewStyle = { flex: 1, minWidth: 0, minHeight: 0 };

/** Beside the picture in a wide window, 360 px, and in any window lying on its
 *  side, a phone in landscape, 300 px; under it in a window standing up. */
export function panelPlacement({
  width,
  height,
}: Readonly<{ width: number; height: number }>): PanelPlacement {
  if (width >= WIDE) {
    return { beside: true, panelWidth: WIDE_PANEL };
  }
  if (width > height) {
    return { beside: true, panelWidth: PHONE_PANEL };
  }
  return { beside: false, pictureHeight: Math.round((width * 9) / 16) };
}

/** How wide the picture is in `window`, with the room panel `beside` it taken
 *  off while `open`. */
export function pictureWidth(
  window: Readonly<{ width: number; height: number }>,
  { open }: Readonly<{ open: boolean }>,
): number {
  const placement = panelPlacement(window);
  return open && placement.beside ? window.width - placement.panelWidth : window.width;
}

/** The picture with the whole stage to itself, the panel shut. */
export const SHUT_DOCK: DockStyles = { picture: FILL, panel: null };

/** The open panel in its place beside or under the picture, and the picture
 *  in the rest. */
export function dockStyles(placement: PanelPlacement): DockStyles {
  if (placement.beside) {
    return { picture: FILL, panel: { width: placement.panelWidth } };
  }
  return { picture: { height: placement.pictureHeight }, panel: FILL };
}
