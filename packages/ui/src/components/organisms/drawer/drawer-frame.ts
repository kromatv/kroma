import { type ScaledSize, useWindowDimensions, type ViewStyle } from 'react-native';
import { resolveStyles, type StyleScope, sharedStyle, styles } from '#ui/core';
import { useKeyboardInset } from '#ui/lib/layout/keyboard-inset';
import { type SafeInsets, useSafeInsets } from '#ui/lib/layout/safe-insets';
import { SURFACE_WIDTH, type SurfaceWidth, surfaceGutter } from '#ui/lib/surface/surface-shell';
import { type DrawerSide, isVertical } from './drawer-slide';

const SHEET_ROOM = 96;

interface SheetFrame {
  width: number | undefined;
  distance: number;
  height: number | undefined;
  maxHeight: number | undefined;
  fills: boolean;
}

interface SheetAt {
  side: DrawerSide;
  width: SurfaceWidth;
  height: number | undefined;
  full: boolean;
  inset: number;
  window: ScaledSize;
}

/** The box a sheet takes: a side sheet is a step on the width ladder and the
 *  window's height, a top or bottom one the window's width and its content's
 *  height, held under the window's less room to see the page behind it. */
function sheetFrame(at: Readonly<SheetAt>): SheetFrame {
  if (isVertical(at.side)) {
    const room = Math.max(0, at.window.height - 2 * at.inset - SHEET_ROOM);
    return {
      width: undefined,
      distance: at.window.height,
      height: at.height === undefined ? undefined : Math.min(at.height, room),
      maxHeight: room,
      fills: false,
    };
  }
  const width = at.full ? at.window.width : SURFACE_WIDTH[at.width];
  return { width, distance: width, height: undefined, maxHeight: undefined, fills: true };
}

const EDGE = {
  end: 'panelEnd',
  start: 'panelStart',
  top: 'panelTop',
  bottom: 'panelBottom',
} as const satisfies Record<DrawerSide, string>;

function edgeOf(side: DrawerSide, inset: number, scope: StyleScope): ViewStyle {
  const edges = resolveStyles(sDefinition, scope);
  if (inset) {
    return isVertical(side) ? edges.cardFit : edges.card;
  }
  return edges[EDGE[side]];
}

interface EdgeAt {
  side: DrawerSide;
  inset: number;
  insets: SafeInsets;
  keyboard: number;
}

function bottomClearance(at: Readonly<EdgeAt>): number {
  if (at.side === 'top') {
    return 0;
  }
  const bar = at.inset ? 0 : at.insets.bottom;
  return Math.max(bar, at.keyboard - at.inset);
}

function safeEdgeOf(at: Readonly<EdgeAt>, scope: StyleScope): ViewStyle | null {
  const top = at.inset || at.side === 'bottom' ? 0 : at.insets.top;
  const bottom = bottomClearance(at);
  if (top === 0 && bottom === 0) {
    return null;
  }
  return sharedStyle(
    `drawer:safe:${top}:${bottom}`,
    { paddingTop: top, paddingBottom: bottom },
    scope,
  );
}

const sDefinition = styles({
  panelEnd: { borderStartWidth: 1, borderColor: 'borderStrong', h: '100%' },
  panelStart: { borderEndWidth: 1, borderColor: 'borderStrong', h: '100%' },
  panelTop: { borderBottomWidth: 1, borderColor: 'borderStrong' },
  panelBottom: { borderTopWidth: 1, borderColor: 'borderStrong' },
  card: { border: 'borderStrong', radius: 'xl', overflow: 'hidden', h: '100%' },
  cardFit: { border: 'borderStrong', radius: 'xl', overflow: 'hidden' },
});

interface SheetAsk {
  side: DrawerSide;
  width: SurfaceWidth;
  height: number | undefined;
  fullBelow: number;
  floating: boolean;
}

/** A sheet's frame in the live window, the gap a floating one keeps off the
 *  screen's edges, and the padding that keeps its bands clear of the phone's
 *  bars and of the keyboard. */
function useSheetFrame(ask: Readonly<SheetAsk>, scope: StyleScope) {
  const window = useWindowDimensions();
  const insets = useSafeInsets();
  const keyboard = useKeyboardInset();
  const full = ask.fullBelow > 0 && window.width < ask.fullBelow;
  const inset = ask.floating && !full ? surfaceGutter(window.width) : 0;
  const { side, width, height } = ask;
  return {
    inset,
    frame: sheetFrame({ side, width, height, full, inset, window }),
    safe: safeEdgeOf({ side, inset, insets, keyboard }, scope),
  };
}

export type { SheetAsk, SheetFrame };
export { edgeOf, safeEdgeOf, sheetFrame, useSheetFrame };
