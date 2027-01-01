import type { KromaClient } from '@kromatv/client';
import type { ItemId, OnScreen, PersonOnScreen } from '@kromatv/client/media';
import { whenAnswered } from '@kromatv/core/react';
import { useEffect, useState } from 'react';
import type { OnScreenData, PersonSeen } from '#ui/components/organisms/player/lib/on-screen';

const FACE_W = 96;

/** Who is on screen in a title and the songs heard in it, for `<Player.OnScreen data>`.
 *  Undefined until the answer arrives, and for good when the server cannot say.
 *  Without a client, nothing is asked. */
export function useOnScreen(client: KromaClient | null, id: ItemId): OnScreenData | undefined {
  const [loaded, setLoaded] = useState<{ id: ItemId; data: OnScreenData }>();
  useEffect(
    () =>
      client
        ? whenAnswered(client.media.onScreen(id), (answer) =>
            setLoaded({ id, data: shown(client, answer) }),
          )
        : undefined,
    [client, id],
  );
  return client && loaded?.id === id ? loaded.data : undefined;
}

function shown(client: KromaClient, { cast, songs }: OnScreen): OnScreenData {
  const person = ({ profileUrl, ...member }: PersonOnScreen): PersonSeen => ({
    ...member,
    id: String(member.tmdbId ?? member.name),
    photo: client.media.artwork.resolve(profileUrl, FACE_W),
  });
  return { cast: (cast ?? []).map(person), songs: songs ?? [] };
}
