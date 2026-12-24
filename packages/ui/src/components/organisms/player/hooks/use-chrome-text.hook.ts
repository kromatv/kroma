import type { TextStyle } from 'react-native';
import { sharedStyle, useStyleScope } from '#ui/core';
import { fontSizes, typeSpec } from '#ui/core/tokens';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { px } from '../lib/metrics';

interface LineSize {
  near: number;
  far: number;
  /** The line box at `near`, where the design sets one tighter than the role's. */
  lineHeight?: number;
}

const LINES = {
  title: { near: 19, far: typeSpec.subheadingTv.size },
  subtitle: { near: 13, far: typeSpec.metaTv.size },
  time: { near: 18, far: typeSpec.labelTv.size },
  stamp: { near: 14, far: typeSpec.labelTv.size },
  eyebrow: { near: fontSizes.caption, far: typeSpec.overlineTv.size },
  sheetTitle: { near: typeSpec.h2.size, far: typeSpec.headingTv.size },
  cardEyebrow: { near: typeSpec.overline.size, far: typeSpec.overlineTv.size },
  cardTitle: { near: fontSizes.controlTitle, far: typeSpec.bodyTv.size, lineHeight: 23 },
  faceTitle: { near: typeSpec.cardTitle.size, far: typeSpec.bodyTv.size, lineHeight: 21 },
  note: { near: typeSpec.meta.size, far: typeSpec.metaTv.size },
  headline: { near: typeSpec.cardTitle.size, far: typeSpec.bodyTv.size },
  fact: { near: fontSizes.caption, far: typeSpec.metaTv.size },
  figure: { near: typeSpec.meta.size, far: typeSpec.footnoteTv.size },
  figureTitle: { near: fontSizes.micro, far: typeSpec.footnoteTv.size },
} as const satisfies Record<string, LineSize>;

type ChromeLine = keyof typeof LINES;

const FAR_LEADING = 1.25;

function nearSize({ near, lineHeight }: LineSize, scale: number): TextStyle {
  return { fontSize: px(scale, near), ...(lineHeight === undefined ? {} : { lineHeight }) };
}

function farSize({ far }: LineSize): TextStyle {
  return { fontSize: far, lineHeight: Math.round(far * FAR_LEADING) };
}

/** The size of each line of the player's chrome. `scale` is the chrome's, for the lines
 * that shrink with it; a television's lines keep the size they are read at from a sofa. */
export function useChromeText(scale = 1): (line: ChromeLine) => TextStyle {
  const scope = useStyleScope();
  if (useEntryDefaults().size === 'tv') {
    return (line) => sharedStyle(`chrome-text:${line}:tv`, farSize(LINES[line]), scope);
  }
  return (line) => sharedStyle(`chrome-text:${line}:${scale}`, nearSize(LINES[line], scale), scope);
}
