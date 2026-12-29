import type { ReactNode } from 'react';
import {
  type ColorValue,
  type CornerValue,
  type StyleScope,
  sharedStyle,
  useStyleScope,
} from '#ui/core';
import { Box } from '#ui/components/atoms/box';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Img, MovingArt } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { namedText } from '#ui/lib/a11y/named-text';
import { useAvatarStack } from '#ui/lib/parts/avatar-stack';
import { gradientFor, initialsOf, inkOn } from './avatar-face';
import { shapeOf } from './avatar-shape';

interface AvatarProps {
  name?: string;
  /** Photo URL. Falls back to the initials on error or when absent. */
  src?: string | null;
  /** The same picture moving, laid over `src` while it plays. */
  motion?: string | null;
  /** Plays `motion` for as long as it is true. Left out, it plays while the
   *  control the avatar is in is pointed at or focused. */
  playing?: boolean;
  /** Diameter in px. Defaults to the <AvatarGroup>'s, then to 64. */
  size?: number;
  /** Seed for the deterministic gradient. Defaults to `name`. */
  seed?: string;
  /** Override the gradient outright (the cast row cycles by position). */
  gradient?: string;
  /**
   * How round the corner is, as a FRACTION of the size: 0 is a square, 0.5 is a
   * circle, and the default 0.16 is the design's rounded square.
   *
   * A ratio rather than pixels, because everything else about an avatar already
   * scales with `size` - the initials, the padlock, the icon inside it - and a
   * fixed 24px corner does not: it reads as a squircle at 48 and as a barely
   * softened box at 200, so the same profile changes shape between the list row
   * and the picker. One `roundness` looks the same at every size.
   */
  roundness?: number;
  /** A full circle: the profile picker's disc and the cast row. The same as
   *  `roundness={0.5}`, spelled the way the design speaks about it. */
  circle?: boolean;
  /** Amber padlock badge for a PIN-protected profile. */
  locked?: boolean;
  /** A glyph in the corner badge, drawn the way `locked` draws its padlock. */
  badge?: IconName;
  /** A status colour as a dot in the bottom end corner. A badge takes its place. */
  dot?: ColorValue;
}

const initialsType = (size: number, ink: ColorValue, scope: StyleScope) =>
  sharedStyle(
    `avatar:initials:${size}:${ink}`,
    {
      font: 'display',
      fontWeight: '700',
      fontSize: Math.round(size * 0.38),
      lineHeight: Math.round(size * 0.46),
      color: ink,
    },
    scope,
  );

function AvatarInitials({
  name,
  size,
  fill,
}: Readonly<{ name: string; size: number; fill: string }>) {
  const scope = useStyleScope();
  return (
    <Box fill center>
      <Text style={initialsType(size, inkOn(fill), scope)}>{initialsOf(name)}</Text>
    </Box>
  );
}

function unseenPhoto(name: string, initials: ReactNode) {
  return {
    placeholder: (
      <Box fill aria-hidden>
        {initials}
      </Box>
    ),
    fallback: (
      <Box fill {...(name ? namedText(name) : { 'aria-hidden': true })}>
        {initials}
      </Box>
    ),
  };
}

type FaceProps = Readonly<
  Pick<AvatarProps, 'src' | 'seed' | 'gradient' | 'motion' | 'playing'> & {
    name: string;
    size: number;
    corner: CornerValue;
  }
>;

function AvatarFace({
  name,
  src = null,
  size,
  corner,
  seed = name,
  gradient = gradientFor(seed),
  motion,
  playing,
}: FaceProps) {
  const initials = <AvatarInitials name={name} size={size} fill={gradient} />;
  return (
    <>
      <Img
        src={src}
        background={gradient}
        radius={corner}
        fill
        alt={name}
        {...unseenPhoto(name, initials)}
      />
      {motion ? <MovingArt src={motion} radius={corner} playing={playing} /> : null}
    </>
  );
}

/** The profile or cast disc: the photo when there is one, otherwise a gradient
 *  seeded from the person with their initials, so a profile is never a blank
 *  circle and keeps the same colour everywhere it appears. */
function Avatar({
  name = '',
  size: asked,
  roundness,
  circle,
  locked,
  badge,
  dot,
  ...face
}: Readonly<AvatarProps>) {
  const stack = useAvatarStack();
  const size = asked ?? stack?.size ?? 64;
  const { corner, badgeInset } = shapeOf({ size, roundness, circle: circle || stack !== null });
  return (
    // Not clipped here: `Img` clips the art to `corner`, and a clip on this box would cut into the
    // badge.
    <Box w={size} h={size} radius={corner} center>
      <AvatarFace {...face} name={name} size={size} corner={corner} />
      <AvatarCorner size={size} inset={badgeInset} badge={locked ? 'lock' : badge} dot={dot} />
    </Box>
  );
}

function AvatarCorner({
  size,
  inset,
  badge,
  dot,
}: Readonly<{ size: number; inset: number; badge?: IconName; dot?: ColorValue }>) {
  if (!badge && dot === undefined) {
    return null;
  }
  const disc = badge ? Math.max(24, size * 0.2) : Math.max(10, Math.round(size * 0.22));
  return (
    <Box
      absolute
      end={inset}
      bottom={inset}
      w={disc}
      h={disc}
      center
      radius="circle"
      bg={badge ? 'bg/80' : dot}
      border={badge ? undefined : 'bg'}
    >
      {badge ? <Icon name={badge} size={Math.max(14, size * 0.11)} color="accentText" /> : null}
    </Box>
  );
}

export type { AvatarProps };
export { Avatar };
