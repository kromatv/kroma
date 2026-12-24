// Profile / cast avatar, from the design system. Seeds its gradient from
// `posterColors(name)`, the per-title palette used for artwork placeholders,
// not the five-way profile palette the TV pickers use.

import { movingAvatar } from '@kromatv/client/accounts';
import { posterColors, sizedImageUrl } from '@kromatv/core';
import { Avatar as KitAvatar, tintGradient } from '@kromatv/ui/kit';

export function Avatar({
  uri,
  name,
  size = 40,
  circle = true,
  locked = false,
  playing = false,
}: Readonly<{
  uri: string | null | undefined;
  name: string | null | undefined;
  size?: number;
  /** A disc (a row's mark), or the rounded square the pickers use. */
  circle?: boolean;
  /** Draws the kit's padlock, scaled with the avatar. */
  locked?: boolean;
  /** Keeps an avatar of the server moving. */
  playing?: boolean;
}>) {
  const label = name?.trim() || '?';
  const src = uri ? sizedImageUrl(uri, size) : null;
  return (
    <KitAvatar
      name={label}
      src={src}
      motion={movingAvatar(src)}
      playing={playing}
      size={size}
      circle={circle}
      locked={locked}
      gradient={tintGradient(posterColors(label))}
    />
  );
}
