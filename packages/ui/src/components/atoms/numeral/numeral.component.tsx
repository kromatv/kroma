import { useId } from 'react';
import { View } from 'react-native';
import { activeTheme, color as resolve, useStyleScope } from '#ui/core';
import type { ColorToken } from '#ui/core/tokens';
import { Defs, G, Mask, Path, Rect, Svg } from '#ui/lib/svg.component';
import { NUMERAL_BOX, NUMERAL_GLYPHS } from './numeral-glyphs.gen';

const OVERLAP = 0.1;
const DEFAULT_THICKNESS = 3;

interface NumeralProps {
  /** A fraction is cut to its whole part, a sign is dropped. */
  value: number;
  /** In px, outline included. */
  height: number;
  /** Outline colour. Defaults to `textDim`. */
  color?: ColorToken;
  /** The colour of whatever it stands on, which is what reads as hollow. Defaults to `bg`. */
  fill?: ColorToken;
  /** Outline weight in px. Defaults to 3. */
  thickness?: number;
  /** The column to fit, in px: a number too wide for it at `height` is drawn smaller. */
  maxWidth?: number;
  /** Names it to assistive tech. Left out inside a control that already says the number. */
  label?: string;
}

interface Placed {
  key: string;
  d: string;
  x: number;
}

function digitsOf(value: number): number[] {
  if (!Number.isFinite(value)) {
    return [];
  }
  return Array.from(String(Math.trunc(Math.abs(value)))).map(Number);
}

function place(value: number, height: number, thickness: number) {
  const edge = thickness / 2;
  const scale = Math.max(height - thickness, 0) / NUMERAL_BOX;
  const gap = -height * OVERLAP;
  const placed: Placed[] = [];
  let x = edge;
  for (const [at, digit] of digitsOf(value).entries()) {
    const glyph = NUMERAL_GLYPHS[digit];
    if (!glyph) {
      continue;
    }
    placed.push({ key: `${at}:${digit}`, d: glyph.d, x });
    x += glyph.width * scale + gap;
  }
  const width = placed.length === 0 ? 0 : x - gap + edge;
  return { placed, scale, width, height };
}

interface Fit {
  height: number;
  thickness: number;
  maxWidth?: number;
}

function fit(value: number, { height, thickness, maxWidth }: Fit) {
  const natural = place(value, height, thickness);
  if (maxWidth === undefined || natural.width <= maxWidth) {
    return natural;
  }
  const digits = digitsOf(value);
  const drawn = digits.reduce((sum, digit) => sum + (NUMERAL_GLYPHS[digit]?.width ?? 0), 0);
  const perHeight = drawn / NUMERAL_BOX - OVERLAP * (digits.length - 1);
  const fixed = thickness - (thickness * drawn) / NUMERAL_BOX;
  return place(value, Math.max(Math.floor((maxWidth - fixed) / perHeight), 0), thickness);
}

interface Ink {
  scale: number;
  thickness: number;
  stroke: string;
  ground: string;
}

interface DigitProps extends Ink {
  d: string;
  x: number;
}

function Digit({ d, x, scale, thickness, stroke, ground }: Readonly<DigitProps>) {
  return (
    <Path
      d={d}
      transform={`translate(${x} ${thickness / 2}) scale(${scale})`}
      fill={ground}
      stroke={stroke}
      strokeWidth={thickness / scale}
      strokeLinejoin="round"
    />
  );
}

/** How wide `<Numeral>` draws `value` at `height`, for a layout that has to
 * reserve its column before it is drawn. */
function numeralWidth(value: number, height: number, thickness = DEFAULT_THICKNESS): number {
  return Math.ceil(place(value, height, thickness).width);
}

/** The column that holds any single digit at `height`: the width of the widest
 * one. A row of ranks reserves this and passes it as `maxWidth`. */
function numeralColumn(height: number, thickness = DEFAULT_THICKNESS): number {
  return Math.max(...NUMERAL_GLYPHS.map((_, digit) => numeralWidth(digit, height, thickness)));
}

interface Box {
  width: number;
  height: number;
}

interface Layers {
  id: string;
  placed: readonly Placed[];
  ink: Ink;
}

const maskOf = (id: string, at: number) => `${id}-${at}`;

function Covers({ id, placed, ink, width, height }: Readonly<Layers & Box>) {
  if (placed.length < 2) {
    return null;
  }
  const knockout = { ...ink, stroke: 'black', ground: 'black' };
  return (
    <Defs>
      {placed.slice(1).map((over, at) => (
        <Mask
          key={over.key}
          id={maskOf(id, at)}
          maskUnits="userSpaceOnUse"
          x={0}
          y={0}
          width={width}
          height={height}
        >
          <Rect width={width} height={height} fill="white" />
          <Digit d={over.d} x={over.x} {...knockout} />
        </Mask>
      ))}
    </Defs>
  );
}

function Digits({ id, placed, ink }: Readonly<Layers>) {
  return placed.map((digit, at) => (
    <G key={digit.key} mask={at < placed.length - 1 ? `url(#${maskOf(id, at)})` : undefined}>
      <Digit d={digit.d} x={digit.x} {...ink} />
    </G>
  ));
}

interface FigureProps extends Layers {
  box: Box;
  label?: string;
}

function Figure({ id, placed, ink, box, label }: Readonly<FigureProps>) {
  const width = Math.ceil(box.width);
  return (
    <View
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
    >
      <Svg width={width} height={box.height} viewBox={`0 0 ${width} ${box.height}`}>
        <Covers id={id} placed={placed} ink={ink} width={width} height={box.height} />
        <Digits id={id} placed={placed} ink={ink} />
      </Svg>
    </View>
  );
}

/**
 * A number drawn as outlines in the display face: the rank beside a poster in
 * a top ten. It is a shape rather than text, so it takes any height and looks
 * the same on a television, a phone and a browser.
 */
function Numeral({
  value,
  height,
  color = 'textDim',
  fill = 'bg',
  thickness = DEFAULT_THICKNESS,
  maxWidth,
  label,
}: Readonly<NumeralProps>) {
  const theme = activeTheme(useStyleScope().theme);
  const id = useId();
  const fitted = fit(value, { height, thickness, maxWidth });
  if (fitted.placed.length === 0 || fitted.scale === 0) {
    return null;
  }
  const ink = {
    scale: fitted.scale,
    thickness,
    stroke: resolve(color, theme),
    ground: resolve(fill, theme),
  };
  return <Figure id={id} placed={fitted.placed} ink={ink} box={fitted} label={label} />;
}

export type { NumeralProps };
export { Numeral, numeralColumn, numeralWidth };
