import type { UserId } from '@kromatv/client/accounts';
import type { Room, Watcher } from '@kromatv/client/together';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSignedInClient } from '#app/shared/platform/app-platform';

/** `room` to invite people to; `listed` once the list should load, and
 * `onSent` once the invitations are sent. */
export interface RoomInviteOptions {
  room: Room;
  listed: boolean;
  onSent: () => void;
}

function outside(people: readonly Watcher[] | undefined, room: Room): Watcher[] | undefined {
  return people?.filter(({ userId }) => !room.members.some((member) => member.userId === userId));
}

/** The people who may join `room` and are not in it yet, the ones picked, and
 * Invite: it sends them their invitation, or says it failed and leaves the
 * picks alone. */
export function useRoomInvite({ room, listed, onSent }: RoomInviteOptions) {
  const client = useSignedInClient();
  const people = useQuery({ ...client.query.together.people(room.itemId), enabled: listed });
  const [picks, setPicks] = useState<readonly UserId[]>([]);
  const sent = useMutation({
    mutationFn: () => client.together.invite(room.id, picks),
    onSuccess: () => {
      setPicks([]);
      onSent();
    },
  });
  return {
    people: outside(people.data, room),
    picks,
    setPicks,
    send: () => sent.mutate(),
    busy: sent.isPending,
    failed: sent.isError,
  };
}
