import type { Watcher } from '@kromatv/client/together';
import { AvatarGroup, type ColorValue } from '@kromatv/ui/kit';
import type { ComponentType } from 'react';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';

const FACES = 3;

/** One face of {@link RoomFaces}: `person`, `size` px across. */
export interface RoomFaceProps<T extends Watcher> {
  person: T;
  size: number;
}

interface RoomFacesProps<T extends Watcher> {
  people: readonly T[];
  size: number;
  most?: number;
  face?: ComponentType<RoomFaceProps<T>>;
  ring?: ColorValue;
}

function Plain({ person, size }: Readonly<RoomFaceProps<Watcher>>) {
  return <WatcherAvatar watcher={person} size={size} />;
}

/** The faces of the first people in a room, three unless `most` says fewer,
 *  overlapping, `size` px across, named together to assistive tech; `face`
 *  draws each, by default their avatar alone, and `ring` is the colour they
 *  sit on, by default the page's. */
export function RoomFaces<T extends Watcher>({
  people,
  size,
  most = FACES,
  face: Face = Plain,
  ring,
}: Readonly<RoomFacesProps<T>>) {
  return (
    <AvatarGroup.Root label={people.map(({ name }) => name).join(', ')} size={size} ring={ring}>
      {people.slice(0, most).map((person) => (
        <Face key={person.userId} person={person} size={size} />
      ))}
    </AvatarGroup.Root>
  );
}
