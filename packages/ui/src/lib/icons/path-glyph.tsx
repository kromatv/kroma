import { Platform, processColor } from 'react-native';
import {
  RNSVGGroup as Group,
  RNSVGPath as Path,
  RNSVGSvgAndroid,
  RNSVGSvgIOS,
} from 'react-native-svg';
import type { GlyphPath, PathGlyphProps } from './path-glyph-types';

type Paint = (color: string, weight: number) => object;

const Svg = Platform.OS === 'android' ? RNSVGSvgAndroid : RNSVGSvgIOS;
const VIEW_BOX = {
  minX: 0,
  minY: 0,
  vbWidth: 24,
  vbHeight: 24,
  align: 'xMidYMid',
  meetOrSlice: 0,
};
const ROUND = 1;
const PEN = ['fill', 'stroke', 'strokeWidth', 'strokeLinecap', 'strokeLinejoin'];
const INK = ['fill', 'stroke'];

const brush = (paint: string, color: string) =>
  paint === 'none'
    ? null
    : { type: 0, payload: processColor(paint === 'currentColor' ? color : paint) };

const pen: Paint = (color, weight) => ({
  fill: null,
  stroke: brush(color, color),
  strokeWidth: weight,
  strokeLinecap: ROUND,
  strokeLinejoin: ROUND,
  propList: PEN,
});

const ink: Paint = (color) => ({ fill: brush(color, color), stroke: null, propList: INK });

function ownPaint({ fill, stroke, opacity = '1' }: Exclude<GlyphPath, string>, color: string) {
  const own: object = {
    opacity: Number(opacity),
    ...(fill ? { fill: brush(fill, color) } : null),
    ...(stroke ? { stroke: brush(stroke, color) } : null),
  };
  return own;
}

function drawn(path: GlyphPath, color: string, paint: object) {
  return typeof path === 'string' ? (
    <Path key={path} {...paint} d={path} />
  ) : (
    <Path key={path.d} {...paint} {...ownPaint(path, color)} d={path.d} />
  );
}

function pathGlyph(slug: string, paths: readonly GlyphPath[], paintOf: Paint) {
  function PathGlyph({
    size = 24,
    color = 'black',
    strokeWidth = 2,
    opacity,
    style,
  }: Readonly<PathGlyphProps>) {
    const paint = paintOf(color, strokeWidth);
    return (
      <Svg
        {...VIEW_BOX}
        bbWidth={size}
        bbHeight={size}
        style={[{ width: size, height: size, opacity }, style]}
      >
        <Group>{paths.map((path) => drawn(path, color, paint))}</Group>
      </Svg>
    );
  }
  PathGlyph.displayName = slug;
  return PathGlyph;
}

/** A glyph drawn with a pen: `outline('check', 'M5 12l5 5l10 -10')`. */
export const outline = (slug: string, ...paths: readonly GlyphPath[]) =>
  pathGlyph(slug, paths, pen);

/** A glyph drawn as solid shapes. */
export const filled = (slug: string, ...paths: readonly GlyphPath[]) => pathGlyph(slug, paths, ink);
