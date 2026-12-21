import { type ReactElement, useId } from 'react';
import {
  type ArtGradient,
  type ArtPaint,
  type ArtShape,
  REACTION_ART,
  type ReactionFaceKind,
} from '#ui/lib/art/reaction-art';
import {
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
  Svg,
} from '#ui/lib/host/svg.component';

interface ReactionFaceProps {
  kind: ReactionFaceKind;
  /** Width and height in px. */
  size?: number;
}

const paint = (fill: ArtPaint | undefined, scope: string) =>
  fill === undefined || typeof fill === 'string' ? fill : `url(#${scope}-${fill.gradient})`;

function gradient({ id, type, stops }: ArtGradient, scope: string): ReactElement {
  const children = stops.map(([offset, color]) => (
    <Stop key={offset} offset={offset} stopColor={color} />
  ));
  if (type === 'radial') {
    return (
      <RadialGradient key={id} id={`${scope}-${id}`} cx="40%" cy="32%" r="75%">
        {children}
      </RadialGradient>
    );
  }
  return (
    <LinearGradient key={id} id={`${scope}-${id}`} x1="0" y1="0" x2="0" y2="1">
      {children}
    </LinearGradient>
  );
}

function drawn(art: ArtShape, n: number, scope: string): ReactElement {
  if (art.shape === 'ellipse') {
    const { cx, cy, rx, ry, fill } = art;
    return <Ellipse key={n} cx={cx} cy={cy} rx={rx} ry={ry} fill={paint(fill, scope)} />;
  }
  const { d, fill, stroke, width } = art;
  return (
    <Path
      key={n}
      d={d}
      fill={paint(fill, scope) ?? 'none'}
      stroke={stroke}
      strokeWidth={width}
      strokeLinecap="round"
    />
  );
}

/** One of the six reactions, drawn in colour: a heart, a laughing face, a
 *  surprised one, a sad one, a flame and a star. A picture only, named by the
 *  control or the line it sits in. */
function ReactionFace({ kind, size = 40 }: Readonly<ReactionFaceProps>) {
  const scope = `reaction${useId().replaceAll(/[^\w-]/g, '')}`;
  const art = REACTION_ART[kind];
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>{art.gradients.map((each) => gradient(each, scope))}</Defs>
      {art.shapes.map((each, n) => drawn(each, n, scope))}
    </Svg>
  );
}

export type { ReactionFaceKind } from '#ui/lib/art/reaction-art';
export type { ReactionFaceProps };
export { ReactionFace };
