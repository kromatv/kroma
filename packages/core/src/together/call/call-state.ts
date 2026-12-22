import type { UserId } from '@kromatv/client/accounts';
import type { Room } from '@kromatv/client/together';
import type { CallPicture } from './call-media';
import type { DeviceState } from './own-device';

/** What a room's call is on one device: whether the server and the device both
 * take calls at all, the person's microphone and camera, who is heard right now, and the
 * picture of each face seen, the person included in both. */
export interface RoomCallState {
  open: boolean;
  mic: DeviceState;
  camera: DeviceState;
  speaking: ReadonlySet<UserId>;
  faces: ReadonlyMap<UserId, CallPicture>;
}

/** A call that is not open yet, or no longer. */
export const CLOSED_CALL: RoomCallState = {
  open: false,
  mic: 'off',
  camera: 'off',
  speaking: new Set(),
  faces: new Map(),
};

/** `state` with `userId` heard or not. */
export function heardIn(
  state: RoomCallState,
  userId: UserId,
  { speaking }: { speaking: boolean },
): RoomCallState {
  if (state.speaking.has(userId) === speaking) {
    return state;
  }
  const others = [...state.speaking].filter((other) => other !== userId);
  return { ...state, speaking: new Set(speaking ? [...others, userId] : others) };
}

/** `state` with `picture` as the face of `userId`, or none with null. */
export function facedIn(
  state: RoomCallState,
  userId: UserId,
  picture: CallPicture | null,
): RoomCallState {
  if ((state.faces.get(userId) ?? null) === picture) {
    return state;
  }
  const faces = new Map(state.faces);
  faces.delete(userId);
  return { ...state, faces: picture ? faces.set(userId, picture) : faces };
}

/** `state` with nobody heard whose microphone is off in `room`. */
export function hushedIn(state: RoomCallState, room: Room): RoomCallState {
  const talking = new Set(room.members.filter(({ call }) => call?.mic).map((m) => m.userId));
  const speaking = [...state.speaking].filter((userId) => talking.has(userId));
  return speaking.length === state.speaking.size
    ? state
    : { ...state, speaking: new Set(speaking) };
}
