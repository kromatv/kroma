import type { Watcher } from '@kromatv/client/together';
import { Avatar } from '@kromatv/ui/kit';
import { useClient } from '#tv/shared/navigation/router';

const ROUNDNESS = 0.35;

/** The account avatar of someone in a room, `size` px across: their photo, or
 *  the gradient and initials their id seeds. */
export function WatcherFace({ watcher, size }: Readonly<{ watcher: Watcher; size: number }>) {
  const { artwork } = useClient().media;
  const { userId, name, avatarUrl } = watcher;
  return (
    <Avatar
      name={name}
      seed={userId}
      src={artwork.resolve(avatarUrl ?? undefined, size)}
      size={size}
      roundness={ROUNDNESS}
    />
  );
}
