import type { Watcher } from '@kromatv/client/together';
import { Avatar, type IconName } from '@kromatv/ui/kit';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const CORNER = 0.13;

interface WatcherAvatarProps {
  watcher: Watcher;
  size: number;
  circle?: boolean;
  badge?: IconName;
}

/** The account avatar of someone watching, `size` px across: their photo once
 *  it loads over the gradient and initials their id seeds, in the KROMA
 *  rounded square, or a disc when `circle`, with `badge` in its corner. */
export function WatcherAvatar({ watcher, size, circle, badge }: Readonly<WatcherAvatarProps>) {
  const { imageUrl } = useAppPlatform();
  const { name, userId, avatarUrl } = watcher;
  return (
    <Avatar
      name={name}
      seed={userId}
      src={avatarUrl ? imageUrl(avatarUrl) : null}
      size={size}
      roundness={Math.round(size * CORNER) / size}
      circle={circle}
      badge={badge}
    />
  );
}
