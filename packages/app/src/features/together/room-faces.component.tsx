import type { Watcher } from '@kromatv/client/together';
import { AvatarGroup } from '@kromatv/ui/kit';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';

const FACES = 3;

/** The faces of the first three people in a room, overlapping, `size` px
 *  across, named together to assistive tech. */
export function RoomFaces({
  people,
  size,
}: Readonly<{ people: readonly Watcher[]; size: number }>) {
  return (
    <AvatarGroup.Root label={people.map(({ name }) => name).join(', ')} size={size}>
      {people.slice(0, FACES).map((person) => (
        <WatcherAvatar key={person.userId} watcher={person} size={size} />
      ))}
    </AvatarGroup.Root>
  );
}
