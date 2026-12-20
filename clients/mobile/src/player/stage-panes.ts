import type { ViewStyle } from 'react-native';
import type { FoldBand } from '../../modules/window-fold';

interface Edges {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface Size {
  width: number;
  height: number;
}

/** Where the player's stage puts its picture and its controls. `inline` draws
 *  the controls under the picture, `pane` gathers them past a fold, and with
 *  neither the picture has the stage to itself. */
export interface StagePanes {
  inline: boolean;
  stage: ViewStyle;
  video: ViewStyle;
  pane: ViewStyle | null;
}

/** Lays the stage out for a flat screen, fullscreen or not, or splits it at a
 *  `fold`. A fold that runs across the window, the phone stood like a laptop,
 *  puts the picture on the upright half and the controls on the half lying
 *  flat; one that runs down it, the phone held like a book, puts the picture on
 *  the leading page and the controls on the trailing one. A fold outranks
 *  fullscreen. Inline, the stage keeps inside the safe area on every side, so
 *  the column of system bars beside a closed iPhone Duo's screen never covers
 *  the picture. */
export function stagePanes({
  fullscreen,
  fold,
  window,
  insets,
  direction,
}: Readonly<{
  fullscreen: boolean;
  fold: FoldBand | null;
  window: Size;
  insets: Edges;
  direction: 'ltr' | 'rtl';
}>): StagePanes {
  if (fold) {
    return foldPanes(fold, window, { insets, rtl: direction === 'rtl' });
  }
  if (fullscreen) {
    return { inline: false, stage: {}, video: { flex: 1 }, pane: null };
  }
  return inlinePanes(window, insets);
}

function inlinePanes(window: Size, insets: Edges): StagePanes {
  const height = Math.min(
    ((window.width - insets.left - insets.right) * 9) / 16,
    (window.height - insets.top - insets.bottom) * 0.55,
  );
  return {
    inline: true,
    stage: {
      paddingTop: insets.top,
      paddingBottom: insets.bottom,
      paddingLeft: insets.left,
      paddingRight: insets.right,
    },
    video: { height },
    pane: null,
  };
}

function foldPanes(
  fold: FoldBand,
  window: Size,
  { insets, rtl }: Readonly<{ insets: Edges; rtl: boolean }>,
): StagePanes {
  const sides = {
    paddingTop: insets.top,
    paddingBottom: insets.bottom,
    paddingStart: rtl ? insets.right : insets.left,
    paddingEnd: rtl ? insets.left : insets.right,
  };
  if (fold.width >= fold.height) {
    return {
      inline: false,
      stage: { ...sides, flexDirection: 'column' },
      video: { height: Math.max(0, fold.y - insets.top) },
      pane: { flex: 1, marginTop: fold.height },
    };
  }
  const lead = rtl ? window.width - fold.x - fold.width : fold.x;
  return {
    inline: false,
    stage: { ...sides, flexDirection: 'row' },
    video: { width: Math.max(0, lead - sides.paddingStart) },
    pane: { flex: 1, marginStart: fold.width },
  };
}
