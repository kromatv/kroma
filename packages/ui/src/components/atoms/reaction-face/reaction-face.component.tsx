import { type ReactElement, useId } from 'react';
import {
  type ArtGradient,
  type ArtPaint,
  REACTION_ART,
  type ReactionFaceKind,
} from '#ui/lib/art/reactions/reaction-art';
import { Defs, Path, RadialGradient, Stop, Svg } from '#ui/lib/host/svg.component';

interface ReactionFaceProps {
  kind: ReactionFaceKind;
  /** Width and height in px. */
  size?: number;
}

const paint = (fill: ArtPaint, scope: string) =>
  typeof fill === 'string' ? fill : `url(#${scope}-${fill.gradient})`;

function gradient({ id, cx, cy, rx, ry, stops }: ArtGradient, scope: string): ReactElement {
  const tall = ry / rx;
  return (
    <RadialGradient
      key={id}
      id={`${scope}-${id}`}
      cx={cx}
      cy={cy}
      r={rx}
      gradientUnits="userSpaceOnUse"
      gradientTransform={`matrix(1 0 0 ${tall} 0 ${cy * (1 - tall)})`}
    >
      {stops.map(([offset, color, opacity]) => (
        <Stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />
      ))}
    </RadialGradient>
  );
}

/** One of the six reactions, drawn in colour from Google's Noto Emoji: a heart,
 *  a laughing face, a surprised one, a sad one, a flame and a star. A picture
 *  only, named by the control or the line it sits in. */
function ReactionFace({ kind, size = 40 }: Readonly<ReactionFaceProps>) {
  const scope = `reaction${useId().replaceAll(/[^\w-]/g, '')}`;
  const art = REACTION_ART[kind];
  return (
    <Svg width={size} height={size} viewBox="0 0 128 128">
      <Defs>{art.gradients.map((each) => gradient(each, scope))}</Defs>
      {art.shapes.map(({ d, fill }) => (
        <Path key={d} d={d} fill={paint(fill, scope)} />
      ))}
    </Svg>
  );
}

export type { ReactionFaceKind } from '#ui/lib/art/reactions/reaction-art';
export type { ReactionFaceProps };
export { ReactionFace };
