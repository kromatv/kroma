import type { RoomId } from '@kromatv/client/together';
import { RoomChat } from './room-chat';

interface HeldChat {
  roomId: RoomId;
  chat: RoomChat;
}

const held = new WeakMap<object, HeldChat>();

/** What is said in `roomId`, as this device heard it over `server`: the same
 * chat for the player there and for what stays beside a television, so the
 * conversation goes on as one takes over from the other. The device keeps one
 * room's at a time. */
export function chatOnDevice(server: object, roomId: RoomId): RoomChat {
  const kept = held.get(server);
  if (kept?.roomId === roomId) {
    return kept.chat;
  }
  const chat = new RoomChat();
  held.set(server, { roomId, chat });
  return chat;
}
