import { MessageText, type Watcher } from '@kromatv/client/together';
import type { RoomPresence } from '@kromatv/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

/** The message `me` writes to the room of `session`, and Send: it sends it
 * once it is one, trimmed, and empties the field, or says it failed and
 * leaves the text alone. `invalid` while what is written is too long. */
export function useRoomMessage(session: RoomPresence, me: Watcher) {
  const [text, setText] = useState('');
  const sent = useMutation({
    mutationFn: (said: string) => session.message(said, me),
    onSuccess: () => setText(''),
  });
  const valid = MessageText.safeParse(text).success;
  const ready = valid && !sent.isPending;
  return {
    text,
    setText,
    ready,
    invalid: !valid && text.trim() !== '',
    send: () => {
      if (ready) {
        sent.mutate(text);
      }
    },
    busy: sent.isPending,
    failed: sent.isError,
  };
}
