// One pure function of the window, as the native builds have no media queries. The canvas keeps
// its width: the list becomes a drawer first, then the inspector docks under it. What a reader
// dragged belongs to <Resizable>.

import { useWindowDimensions } from 'react-native';

type LayoutMode = 'wide' | 'medium' | 'compact';

// Below 1240 the sidebar, the inspector and a readable canvas no longer fit; below 880 not even
// the first and the last.
const BREAKPOINTS = { wide: 1240, medium: 880 } as const;

interface WorkbenchLayout {
  mode: LayoutMode;
  nav: 'column' | 'drawer';
  panel: 'side' | 'below';
  navWidth: number;
  panelWidth: number;
  panelHeight: number;
  gutter: number;
  stagePad: number;
  width: number;
  height: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(value)));

function modeFor(width: number): LayoutMode {
  if (width >= BREAKPOINTS.wide) {
    return 'wide';
  }
  return width >= BREAKPOINTS.medium ? 'medium' : 'compact';
}

const GUTTER = { wide: 28, medium: 22, compact: 16 } as const;

// A width of 0 is not measured yet, not a narrow phone: a first frame takes a desk's layout.
const ASSUMED = { width: 1440, height: 900 } as const;

/** What a drag may not take from the canvas: enough width for the phone
 * viewport (390 plus its bezel) at 1:1, and enough height for the toolbar, the
 * heading, the tab row and a band of stage under them. */
const MIN_CANVAS = { width: 480, height: 320 } as const;

/** A dragged region's own floor - the size its contents stop working at, well
 * under the size it is computed at. There is no matching ceiling: how large a
 * region may get is whatever the canvas can spare, which is what the canvas's
 * own floor already says. */
const REGION_MIN = { nav: 200, panel: 280, dock: 160 } as const;

/** What the docked inspector shows when it is shut: its tab row and nothing
 * else. */
const DOCK_COLLAPSED = 38;

/** The layout for a window of this size. Pure, so it is testable without a
 * renderer and identical on every target. */
function layoutFor(rawWidth: number, rawHeight: number): WorkbenchLayout {
  const width = rawWidth || ASSUMED.width;
  const height = rawHeight || ASSUMED.height;
  const mode = modeFor(width);
  const compact = mode === 'compact';
  return {
    mode,
    nav: compact ? 'drawer' : 'column',
    panel: mode === 'wide' ? 'side' : 'below',
    // Never the whole window: the canvas behind it shows that it is a drawer.
    navWidth: compact ? clamp(width * 0.82, 240, 330) : clamp(width * 0.19, 232, 288),
    panelWidth: clamp(width * 0.23, 320, 400),
    panelHeight: clamp(height * 0.34, 220, 380),
    gutter: GUTTER[mode],
    stagePad: compact ? 16 : 32,
    width,
    height,
  };
}

/** The live layout. Re-reads on rotation and on every window resize. */
function useLayout(): WorkbenchLayout {
  const { width, height } = useWindowDimensions();
  return layoutFor(width, height);
}

export type { WorkbenchLayout };
export { BREAKPOINTS, DOCK_COLLAPSED, layoutFor, MIN_CANVAS, REGION_MIN, useLayout };
