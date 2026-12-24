import { movingAvatar } from '@kromatv/client/accounts';
import { sizedImageUrl } from '@kromatv/core';
import {
  Avatar,
  classes,
  type StyleScope,
  sharedStyle,
  styles,
  useStyleScope,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { imageUrl } from '#web/shared/lib/connection/api';

// The deterministic gradient + initials are the design system's own, so an
// account keeps the same colour on the TV, the phone and here.
export { gradientFor as avatarGradient, initialsOf as initials } from '@kromatv/ui/kit';

/**
 * Account avatar in the KROMA shape: a rounded-square gradient with Schibsted
 * initials, with the uploaded WebP photo layered over it once loaded (the kit
 * Avatar handles the swap, so SSR shows initials and the photo fades in).
 */

/** Under this many pixels nobody sees an avatar move. */
const WATCHABLE = 64;

const s = styles({ block: { display: 'block' } });

/** The corner every account avatar takes at a given size: the KROMA rounded
 *  square is a proportion of the box, so a small one is as square as a large. */
export function avatarCorner(size: number): number {
  return Math.round(size * 0.13);
}

const boxOf = (size: number, corner: number, scope: StyleScope) =>
  sharedStyle(
    `avatar:${size}:${corner}`,
    { width: size, height: size, borderRadius: corner },
    scope,
  );
export function UserAvatar({
  name,
  avatarUrl,
  seed,
  size = 138,
  radius,
  className = '',
  playing,
}: Readonly<{
  name: string;
  avatarUrl?: string | null;
  seed?: string;
  size?: number;
  radius?: number;
  className?: string;
  /** Keeps an avatar of the server moving. Left out, it moves while the control
   *  it is in is pointed at or focused. */
  playing?: boolean;
}>) {
  const scope = useStyleScope();
  useThemeVersion();

  const corner = radius ?? avatarCorner(size);
  const src = avatarUrl ? imageUrl(sizedImageUrl(avatarUrl, size)) : null;
  return (
    // Block, sized and rounded to exactly the avatar's box: callers put their
    // shadow/ring classes HERE, and a box-shadow only traces a rounded corner
    // the element itself has - while `inline` would add the line box's
    // descender under the disc and shift anything absolutely positioned
    // against the tile (the padlock overlay).
    <span
      className={[className, classes(s.block, boxOf(size, corner, scope))]
        .filter(Boolean)
        .join(' ')}
    >
      <Avatar
        name={name}
        seed={seed}
        src={src}
        motion={size >= WATCHABLE ? movingAvatar(src) : null}
        playing={playing}
        size={size}
        roundness={corner / size}
      />
    </span>
  );
}
