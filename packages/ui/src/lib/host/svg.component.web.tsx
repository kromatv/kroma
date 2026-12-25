import { type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';

// Plain DOM svg: react-native-svg brings a large runtime to redo what the browser does, and its
// prop names are already React DOM's.

import type { SVGProps } from 'react';

import { classes } from '#ui/lib/style/classed';

type El<T> = (props: SVGProps<T>) => React.ReactElement;

export const Svg: El<SVGSVGElement> = (props) => (
  <svg aria-hidden="true" focusable="false" {...props} />
);
export const Path: El<SVGPathElement> = (props) => <path {...props} />;
export const Circle: El<SVGCircleElement> = (props) => <circle {...props} />;
export const Rect: El<SVGRectElement> = (props) => <rect {...props} />;
export const Line: El<SVGLineElement> = (props) => <line {...props} />;
export const Polyline: El<SVGPolylineElement> = (props) => <polyline {...props} />;
export const Polygon: El<SVGPolygonElement> = (props) => <polygon {...props} />;
export const Ellipse: El<SVGEllipseElement> = (props) => <ellipse {...props} />;
export const G: El<SVGGElement> = (props) => <g {...props} />;
export const Defs: El<SVGDefsElement> = (props) => <defs {...props} />;
export const Mask: El<SVGMaskElement> = (props) => <mask {...props} />;
export const LinearGradient: El<SVGLinearGradientElement> = (props) => (
  <linearGradient {...props} />
);
export const RadialGradient: El<SVGRadialGradientElement> = (props) => (
  <radialGradient {...props} />
);
export const Stop: El<SVGStopElement> = (props) => <stop {...props} />;

/** For a document the kit did not build (a QR code, a flag). Its markup is made by the app or
 * bundled, never typed by a user. */

const s = styles({ box: { display: 'flex' } });

const UNSIZED_ROOT = /(<svg)(?=[\s>])(?![^>]*\s(?:width|height)=)/;

const sizeOf = (
  width: number | string | undefined,
  height: number | string | undefined,
  scope: StyleScope,
) => sharedStyle(`svg:${width}:${height}`, { width, height }, scope);
export function SvgXml({
  xml,
  width,
  height,
}: Readonly<{ xml: string | null; width?: number | string; height?: number | string }>) {
  const scope = useStyleScope();

  if (!xml) {
    return null;
  }
  return (
    <div
      className={classes(s.box, sizeOf(width, height, scope))}
      // oxlint-disable-next-line react/no-danger -- app-generated QR SVG built by qrcode-generator from a trusted server URL + server-issued code, never user input.
      dangerouslySetInnerHTML={{
        __html: xml.replace(UNSIZED_ROOT, '$1 width="100%" height="100%"'),
      }}
    />
  );
}
