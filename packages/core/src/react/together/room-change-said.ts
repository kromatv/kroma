import type { RoomChange } from '@kromatv/client/together';
import type { RoomLeftOut, RoomMove } from '../../together';
import type { MessageKey } from '@kromatv/i18n';

/** What a room's history says of each thing someone did to it, `{name}` who
 *  did it and `{time}` where the room stood after. */
export const MOVE_SAID: Readonly<Record<RoomMove, MessageKey>> = {
  play: 'together.didPlay',
  pause: 'together.didPause',
  seek: 'together.didSeek',
  watch: 'together.didWatch',
  join: 'together.didJoin',
  leave: 'together.didLeave',
};

/** What a banner says of each change of a room: null for one it does not name. */
export const CHANGE_SAID: Readonly<Record<RoomChange['kind'], MessageKey | null>> = {
  ...MOVE_SAID,
  stall: 'together.waitingFor',
  catchUp: 'together.willCatchUp',
  other: null,
};

/** What a banner says to someone a room went on without on this device,
 *  `{name}` who moved it on. */
export const LEFT_OUT_SAID: Readonly<Record<RoomLeftOut, MessageKey>> = {
  nextTitle: 'together.cannotWatchNext',
  elsewhere: 'together.elsewhere',
};
