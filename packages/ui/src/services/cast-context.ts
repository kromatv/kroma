import type { DeviceId } from '@kromatv/client';
import type { CastCommand, CastReceiver } from '@kromatv/client/cast';
import type { ItemId } from '@kromatv/client/media';
import type { RoomId } from '@kromatv/client/together';
import { type DiscoveredTv, isGoogleCastReceiver } from '@kromatv/core';
import { createContext, useContext } from 'react';

/** Why an order did not reach a television, as a message key. `cast.titleGone`
 * is the title's failure rather than the set's, so the sender keeps driving it.
 * `cast.notChosen` is a Google Cast chooser closed with no device picked. */
export type CastFailure = 'cast.gone' | 'cast.titleGone' | 'cast.failed' | 'cast.notChosen';

/** Where a title sent to a TV starts: at `positionMs`, by default where the
 * account left it, or where the others are in `roomId`, the room people watch
 * it in together. A Google Cast device plays it alone. */
export interface CastFrom {
  positionMs?: number;
  roomId?: RoomId;
}

/** What a sender can do with the TV it is driving. */
export interface Cast {
  /** The account's receivers: the live ones, then the ones that are off and
   * can be brought back, marked `asleep`. */
  receivers: CastReceiver[];
  /** The receiver being brought back right now, or null. Selecting an `asleep`
   * receiver, or playing on one, starts this. */
  waking: DeviceId | null;
  /** Whether the receiver being brought back is off and this device cannot
   * switch it on, so a person has to. */
  wakingNeedsPower: boolean;
  /** Televisions heard in the room that have no account yet, so cannot be cast
   * to until someone gives them one. Empty on a shell that cannot listen to its
   * own link, which is every shell without the native module. */
  pairable: DiscoveredTv[];
  /** The receiver this sender is driving, or null when playing locally. */
  active: CastReceiver | null;
  /** Whether any TV is available to cast to (drives the button's visibility). */
  available: boolean;
  /** Where the active receiver's playhead is at the moment of the call, in
   * ms. A view that draws it reads `useCastPosition` instead. */
  position: () => number;
  /** Start driving a receiver (or `null` to go back to local playback). */
  select: (receiverId: DeviceId | null) => void;
  /** Start a title on `receiverId`, and drive that TV from now on. */
  playOn: (receiverId: DeviceId, itemId: ItemId, from?: CastFrom) => Promise<CastFailure | null>;
  /** Send an order to the active receiver. */
  send: (command: CastCommand) => Promise<CastFailure | null>;
  /** The last failure, or `cast.kicked` where the television let this remote go,
   * which is not a failure exactly. Cleared on the next success. */
  error: CastFailure | 'cast.kicked' | null;
}

/** What a picker says under a receiver's name: it is being brought back, it
 * is off and has to be switched on by hand, it is off, it is playing
 * something, or it is ready. */
export type CastRowState = 'waking' | 'needsPower' | 'asleep' | 'playing' | 'idle';

/** The state a picker shows for `receiver`, given the session's wake state. */
export function castRowState(
  receiver: CastReceiver,
  cast: Pick<Cast, 'waking' | 'wakingNeedsPower'>,
): CastRowState {
  if (!receiver.asleep) {
    return receiver.nowPlaying ? 'playing' : 'idle';
  }
  if (receiver.id !== cast.waking) {
    return 'asleep';
  }
  return cast.wakingNeedsPower ? 'needsPower' : 'waking';
}

interface PlayingReceiver {
  platform?: string;
  nowPlaying?: { item: { title: string; metadata?: { title?: string | null } | null } };
}

export type CastRowKey =
  | 'cast.waking'
  | 'cast.needsPower'
  | 'cast.asleep'
  | 'cast.idle'
  | 'cast.googleCastHint';

const OFF_HINT = {
  waking: 'cast.waking',
  needsPower: 'cast.needsPower',
  asleep: 'cast.asleep',
} as const;

/** The line under a receiver's name: the title it plays, or the words for its
 * state. `idle` is true when nothing is playing on a KROMA TV, so a list may
 * add who owns it; a Google Cast device has no owner and says what it is. */
export function castRowDetail(
  receiver: PlayingReceiver,
  state: CastRowState,
  t: (key: CastRowKey) => string,
): { text: string; idle: boolean } {
  if (state !== 'playing' && state !== 'idle') {
    return { text: t(OFF_HINT[state]), idle: false };
  }
  const playing = receiver.nowPlaying?.item;
  if (playing) {
    return { text: playing.metadata?.title ?? playing.title, idle: false };
  }
  if (isGoogleCastReceiver(receiver)) {
    return { text: t('cast.googleCastHint'), idle: false };
  }
  return { text: t('cast.idle'), idle: true };
}

const CastCtx = createContext<Cast | null>(null);

/** The cast session. Outside a provider it reads as "no TVs", so a screen can
 * use it unconditionally on a client that never mounted one. */
export function useCast(): Cast {
  return useContext(CastCtx) ?? IDLE;
}

const IDLE: Cast = {
  receivers: [],
  waking: null,
  wakingNeedsPower: false,
  pairable: [],
  active: null,
  available: false,
  position: () => 0,
  select: () => undefined,
  playOn: () => Promise.resolve<CastFailure>('cast.failed'),
  send: () => Promise.resolve<CastFailure>('cast.failed'),
  error: null,
};

export { CastCtx };
