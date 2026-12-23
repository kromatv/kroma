import type { ReactNode } from 'react';
import type { ViewStyle } from 'react-native';
import type { SurfaceWidth } from '#ui/lib/surface/surface-shell';
import type { DrawerSide } from './drawer-slide';
import type { SnapProps } from './drawer-snap';

export interface DrawerRootProps extends SnapProps {
  open: boolean;
  onClose?: () => void;
  /** The sheet's accessible name, and the title of the header the Root draws
   *  when no <Drawer.Header> was composed. */
  title: string;
  /** The edge it slides in from, `end` by default: the right in a left-to-right
   *  language. A `top` or `bottom` sheet spans the window's width. */
  side?: DrawerSide;
  /** A side sheet's step on the kit's width ladder, named for the densest thing
   *  it holds rather than measured in pixels. See `SURFACE_WIDTH`. */
  width?: SurfaceWidth;
  /** A `top` or `bottom` sheet's height in px, held under the window's. Without
   *  it the sheet is as tall as its content. Ignored on a side. */
  height?: number;
  /** Heights a `top` or `bottom` sheet rests at, in px, smallest first. A
   *  `<Drawer.Handle>` steps between them, and they win over `height`. */
  snapPoints?: readonly number[];
  /** The height the sheet rests at, one of `snapPoints`: the first by default. */
  snapPoint?: number;
  defaultSnapPoint?: number;
  /** Viewport width under which the panel takes the whole screen (the phone
   *  nav sheet). 0 keeps the fixed width everywhere. */
  fullBelow?: number;
  /** Held off the screen's edges with every corner rounded; ignored under `fullBelow`. */
  floating?: boolean;
  /** Surface overrides (a nav sheet's darker fill), merged over the panel. */
  panelStyle?: ViewStyle;
  /** Horizontal padding shared by the three bands. 0 hands the surface to
   *  content that owns its own layout (a navigation sheet). */
  pad?: number;
  /** The sheet's bands: a `<Drawer.Header>`, a `<Drawer.Panel>` and a
   *  `<Drawer.Footer>`, each optional. Anything else is the panel's content. */
  children?: ReactNode;
}
