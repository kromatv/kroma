import type { ScaledSize, ViewStyle } from 'react-native';
import { resolveStyles, type StyleScope, sharedStyle, styles } from '#ui/core';
import type { SafeInsets } from '#ui/lib/safe-insets';
import { SURFACE_WIDTH, type SurfaceWidth } from '#ui/lib/surface-shell';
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

function safeEdgeOf(
  at: Readonly<{ side: DrawerSide; inset: number; insets: SafeInsets }>,
  scope: StyleScope,
): ViewStyle | null {
  if (at.inset) {
    return null;
  }
  const top = at.side === 'bottom' ? 0 : at.insets.top;
  const bottom = at.side === 'top' ? 0 : at.insets.bottom;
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

export type { SheetFrame };
export { edgeOf, safeEdgeOf, sheetFrame };
