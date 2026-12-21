import type { Watcher } from '@kromatv/client/together';
import { Avatar } from '@kromatv/ui/kit';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const CORNER = 0.13;

/** The account avatar of someone watching, `size` px across: their photo once
 *  it loads over the gradient and initials their id seeds, in the KROMA
 *  rounded square, or a disc when `circle`. */
export function WatcherAvatar({
  watcher,
  size,
  circle,
}: Readonly<{ watcher: Watcher; size: number; circle?: boolean }>) {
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
    />
  );
}
